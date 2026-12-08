import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TypeDocumentGenere } from "@/domain";
import type { DocumentModele, DonneesDocumentCDC, DonneesDocumentSTB } from "@/lib/documents/types";
import { construireZip, xmlEscape, type EntreeZip } from "./zip-odf";

let cacheWatermarkJpg: Buffer | null | undefined;
let cacheLogoCdcCelluleJpg: Buffer | null | undefined;
let cacheLogoCdcBoulangerieJpg: Buffer | null | undefined;

function chargerFichierTemplate(nomFichier: string): Buffer | null {
  try {
    const chemin = path.join(process.cwd(), "src/server/documents/templates", nomFichier);
    return readFileSync(chemin);
  } catch {
    return null;
  }
}

function chargerWatermarkJpg(): Buffer | null {
  if (cacheWatermarkJpg === undefined) cacheWatermarkJpg = chargerFichierTemplate("boulangix-watermark-pdf.jpg");
  return cacheWatermarkJpg;
}

function chargerLogoCdcCelluleJpg(): Buffer | null {
  if (cacheLogoCdcCelluleJpg === undefined) cacheLogoCdcCelluleJpg = chargerFichierTemplate("cdc-logo-cellule.jpg");
  return cacheLogoCdcCelluleJpg;
}

function chargerLogoCdcBoulangerieJpg(): Buffer | null {
  if (cacheLogoCdcBoulangerieJpg === undefined) {
    cacheLogoCdcBoulangerieJpg = chargerFichierTemplate("cdc-logo-boulangerie.jpg");
  }
  return cacheLogoCdcBoulangerieJpg;
}

function dimensionsImage(buf: Buffer, ext: "jpg" | "png"): { width: number; height: number } {
  if (ext === "png" && buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return {
      width: buf.readUInt32BE(16) || 800,
      height: buf.readUInt32BE(20) || 600,
    };
  }
  if (ext === "jpg" && buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1]!;
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        i += 2;
        continue;
      }
      const segLen = buf.readUInt16BE(i + 2);
      if ((marker === 0xc0 || marker === 0xc2) && i + 8 < buf.length) {
        return {
          height: buf.readUInt16BE(i + 5) || 600,
          width: buf.readUInt16BE(i + 7) || 800,
        };
      }
      if (segLen < 2) break;
      i += 2 + segLen;
    }
  }
  return { width: 800, height: 600 };
}

function decoderImageDataUrl(
  dataUrl: string | null | undefined,
): { data: Buffer; ext: "jpg" | "png"; mime: string; width: number; height: number } | null {
  if (!dataUrl) return null;
  const m = dataUrl.match(/^data:image\/(jpeg|jpg|png);base64,(.+)$/i);
  if (!m) return null;
  const ext: "jpg" | "png" = m[1]!.toLowerCase() === "png" ? "png" : "jpg";
  const mime = ext === "png" ? "image/png" : "image/jpeg";
  const data = Buffer.from(m[2]!, "base64");
  if (data.length < 16) return null;
  const { width, height } = dimensionsImage(data, ext);
  return { data, ext, mime, width, height };
}

function paragraphesXml(texte: string, styleName: string): string {
  const lignes = (texte || "—").replaceAll("\r\n", "\n").split("\n");
  return lignes
    .map((l) => `<text:p text:style-name="${styleName}">${xmlEscape(l)}</text:p>`)
    .join("");
}

function lignesPucesOdt(texte: string): string[] {
  const propre = texte.replaceAll("\r\n", "\n").trim();
  if (!propre) return ["-"];
  return propre
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (l.startsWith("-") || l.startsWith("•") ? l : `- ${l}`));
}

function extraireStbSecours(doc: DocumentModele): DonneesDocumentSTB {
  const meta = new Map(doc.metadonnees.map((m) => [m.label.toLowerCase(), m.valeur]));
  const sectionVal = (titreContient: string) =>
    doc.sections
      .find((s) => s.titre.toLowerCase().includes(titreContient))
      ?.paragraphes?.join("\n") ?? "";

  return {
    nomProjet: meta.get("nom du projet") ?? doc.sousTitre,
    dateEmission: meta.get("date d'émission") ?? "jj/mm/aaaa",
    delai: meta.get("délai") ?? "< 18 mois",
    priorite: meta.get("priorité") ?? "P2",
    budget: meta.get("budget") === "Non renseigné" ? "" : (meta.get("budget") ?? ""),
    division: meta.get("division") === "Non renseigné" ? "" : (meta.get("division") ?? ""),
    specialite: meta.get("spécialité") === "Non renseigné" ? "" : (meta.get("spécialité") ?? ""),
    poc: meta.get("poc") === "Non renseigné" ? "" : (meta.get("poc") ?? ""),
    casUsage: sectionVal("cas"),
    contraintes: sectionVal("contraintes"),
    developpementP1: "",
    developpementP2: "",
    developpementP3: "",
    divers: sectionVal("divers"),
  };
}

function genererStbOdt(doc: DocumentModele, stb: DonneesDocumentSTB): Uint8Array {
  const mimetype = "application/vnd.oasis.opendocument.text";
  const watermarkJpg = chargerWatermarkJpg();
  const tableId = `STB_${doc.reference.replace(/[^A-Za-z0-9_-]/g, "_")}`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${
    watermarkJpg
      ? `\n  <manifest:file-entry manifest:full-path="Pictures/boulangix-watermark.jpg" manifest:media-type="image/jpeg"/>`
      : ""
  }
</manifest:manifest>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(stb.nomProjet.trim() || doc.titre)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>GIX Gestion ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.1cm"/>
      <style:text-properties style:font-name="Liberation Sans" fo:font-size="10pt" fo:color="#1e293b"/>
    </style:default-style>
    <style:style style:name="StbMention" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="9.5pt" fo:color="#ff0000"/>
    </style:style>
    <style:style style:name="StbPageNum" style:family="paragraph">
      <style:paragraph-properties fo:text-align="end" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="9.5pt" fo:color="#000000"/>
    </style:style>
    <style:style style:name="StbBannerText" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#ffffff"/>
    </style:style>
    <style:style style:name="StbProjectTitle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#ffffff"/>
    </style:style>
    <style:style style:name="StbValueText" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#000000"/>
    </style:style>
    <style:style style:name="StbSectionTitle" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.28cm" fo:margin-bottom="0.06cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#334155"/>
    </style:style>
    <style:style style:name="StbBodyText" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.06cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="StbDevTag" style:family="text">
      <style:text-properties fo:font-style="italic" fo:color="#334155"/>
    </style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1.4cm" fo:margin-bottom="1.4cm" fo:margin-left="1.8cm" fo:margin-right="1.8cm"/>
      <style:header-style>
        <style:header-footer-properties fo:min-height="0.6cm" fo:margin-bottom="0.2cm"/>
      </style:header-style>
      <style:footer-style>
        <style:header-footer-properties fo:min-height="0.6cm" fo:margin-top="0.2cm"/>
      </style:footer-style>
    </style:page-layout>
    <style:style style:name="StbFooterTbl" style:family="table">
      <style:table-properties style:width="17.4cm" table:align="center" table:border-model="collapsing"/>
    </style:style>
    <style:style style:name="StbFooterColSide" style:family="table-column">
      <style:table-column-properties style:column-width="3.2cm"/>
    </style:style>
    <style:style style:name="StbFooterColCenter" style:family="table-column">
      <style:table-column-properties style:column-width="11cm"/>
    </style:style>
    <style:style style:name="StbFooterCell" style:family="table-cell">
      <style:table-cell-properties fo:border="none" fo:padding="0cm" style:vertical-align="middle"/>
    </style:style>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pm1">
      <style:header>
        <text:p text:style-name="StbMention">DIFFUSION RESTREINTE</text:p>
      </style:header>
      <style:footer>
        <table:table table:name="FooterSTB" table:style-name="StbFooterTbl">
          <table:table-column table:style-name="StbFooterColSide"/>
          <table:table-column table:style-name="StbFooterColCenter"/>
          <table:table-column table:style-name="StbFooterColSide"/>
          <table:table-row>
            <table:table-cell table:style-name="StbFooterCell"><text:p text:style-name="StbPageNum"/></table:table-cell>
            <table:table-cell table:style-name="StbFooterCell"><text:p text:style-name="StbMention">DIFFUSION RESTREINTE</text:p></table:table-cell>
            <table:table-cell table:style-name="StbFooterCell"><text:p text:style-name="StbPageNum"><text:page-number>1</text:page-number>/<text:page-count>1</text:page-count></text:p></table:table-cell>
          </table:table-row>
        </table:table>
      </style:footer>
    </style:master-page>
  </office:master-styles>
</office:document-styles>`;

  const blocPuces = (titre: string, valeur: string) =>
    `<text:p text:style-name="StbSectionTitle">${xmlEscape(titre)}</text:p>${lignesPucesOdt(valeur)
      .map((l) => `<text:p text:style-name="StbBodyText">${xmlEscape(l)}</text:p>`)
      .join("")}`;

  const blocDeveloppement = (tag: string, valeur: string) => {
    const propre = valeur.replaceAll("\r\n", "\n").trim();
    if (!propre) {
      return `<text:p text:style-name="StbBodyText"><text:span text:style-name="StbDevTag">${tag} : </text:span></text:p>`;
    }
    const lignes = propre.split("\n").map((l) => l.trim()).filter(Boolean);
    const premiere = `<text:p text:style-name="StbBodyText"><text:span text:style-name="StbDevTag">${tag} : </text:span>${xmlEscape(lignes[0] ?? "")}</text:p>`;
    const suite = lignes
      .slice(1)
      .map((l) => `<text:p text:style-name="StbBodyText">${xmlEscape(l)}</text:p>`)
      .join("");
    return premiere + suite;
  };

  const contenuCorps = [
    blocPuces("CAS USAGE :", stb.casUsage),
    blocPuces("CONTRAINTES :", stb.contraintes),
    `<text:p text:style-name="StbSectionTitle">DEVELOPPEMENT :</text:p>`,
    blocDeveloppement("P1", stb.developpementP1),
    blocDeveloppement("P2", stb.developpementP2),
    blocDeveloppement("P3", stb.developpementP3),
    blocPuces("DIVERS :", stb.divers),
  ].join("");

  const bgWatermarkXml = watermarkJpg
    ? `<style:background-image xlink:href="Pictures/boulangix-watermark.jpg" xlink:type="simple" xlink:actuate="onLoad" style:position="center center" style:repeat="no-repeat"/>`
    : "";

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="StbTable" style:family="table">
      <style:table-properties style:width="17.4cm" table:align="center" table:border-model="collapsing"/>
    </style:style>
    <style:style style:name="StbCol1" style:family="table-column">
      <style:table-column-properties style:column-width="5.68cm"/>
    </style:style>
    <style:style style:name="StbCol2" style:family="table-column">
      <style:table-column-properties style:column-width="5.60cm"/>
    </style:style>
    <style:style style:name="StbCol3" style:family="table-column">
      <style:table-column-properties style:column-width="6.12cm"/>
    </style:style>
    <style:style style:name="StbRowHeader" style:family="table-row">
      <style:table-row-properties style:min-row-height="0.65cm"/>
    </style:style>
    <style:style style:name="StbRowBody" style:family="table-row">
      <style:table-row-properties style:min-row-height="19.2cm"/>
    </style:style>
    <style:style style:name="StbCellBlue" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#2a6099" fo:border="0.74pt solid #000000" fo:padding="0.15cm" style:vertical-align="middle"/>
    </style:style>
    <style:style style:name="StbCellValue" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #000000" fo:padding="0.14cm" style:vertical-align="middle"/>
    </style:style>
    <style:style style:name="StbCellBody" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #000000" fo:padding="0.35cm" style:vertical-align="top">${bgWatermarkXml}</style:table-cell-properties>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      <table:table table:name="${xmlEscape(tableId)}" table:style-name="StbTable">
        <table:table-column table:style-name="StbCol1"/>
        <table:table-column table:style-name="StbCol2"/>
        <table:table-column table:style-name="StbCol3"/>
        <table:table-row table:style-name="StbRowHeader">
          <table:table-cell table:style-name="StbCellBlue" table:number-columns-spanned="3" office:value-type="string"><text:p text:style-name="StbBannerText">SPECIFICATION TECHNIQUE DU BESOIN</text:p></table:table-cell>
          <table:covered-table-cell/>
          <table:covered-table-cell/>
        </table:table-row>
        <table:table-row table:style-name="StbRowHeader">
          <table:table-cell table:style-name="StbCellBlue" table:number-columns-spanned="2" office:value-type="string"><text:p text:style-name="StbProjectTitle">${xmlEscape(stb.nomProjet.trim() || "NOM DU PROJET")}</text:p></table:table-cell>
          <table:covered-table-cell/>
          <table:table-cell table:style-name="StbCellBlue" office:value-type="string"><text:p text:style-name="StbBannerText">Date d’émission\u00a0: ${xmlEscape(stb.dateEmission || "jj/mm/aaaa")}</text:p></table:table-cell>
        </table:table-row>
        <table:table-row table:style-name="StbRowHeader">
          <table:table-cell table:style-name="StbCellBlue" office:value-type="string"><text:p text:style-name="StbBannerText">Délai</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellBlue" office:value-type="string"><text:p text:style-name="StbBannerText">Priorité</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellBlue" office:value-type="string"><text:p text:style-name="StbBannerText">Budget</text:p></table:table-cell>
        </table:table-row>
        <table:table-row table:style-name="StbRowHeader">
          <table:table-cell table:style-name="StbCellValue" office:value-type="string"><text:p text:style-name="StbValueText">${xmlEscape(stb.delai)}</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellValue" office:value-type="string"><text:p text:style-name="StbValueText">${xmlEscape(stb.priorite)}</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellValue" office:value-type="string"><text:p text:style-name="StbValueText">${xmlEscape(stb.budget)}</text:p></table:table-cell>
        </table:table-row>
        <table:table-row table:style-name="StbRowHeader">
          <table:table-cell table:style-name="StbCellBlue" office:value-type="string"><text:p text:style-name="StbBannerText">Division</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellBlue" office:value-type="string"><text:p text:style-name="StbBannerText">Spécialité</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellBlue" office:value-type="string"><text:p text:style-name="StbBannerText">POC</text:p></table:table-cell>
        </table:table-row>
        <table:table-row table:style-name="StbRowHeader">
          <table:table-cell table:style-name="StbCellValue" office:value-type="string"><text:p text:style-name="StbValueText">${xmlEscape(stb.division)}</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellValue" office:value-type="string"><text:p text:style-name="StbValueText">${xmlEscape(stb.specialite)}</text:p></table:table-cell>
          <table:table-cell table:style-name="StbCellValue" office:value-type="string"><text:p text:style-name="StbValueText">${xmlEscape(stb.poc)}</text:p></table:table-cell>
        </table:table-row>
        <table:table-row table:style-name="StbRowBody">
          <table:table-cell table:style-name="StbCellBody" table:number-columns-spanned="3" office:value-type="string">${contenuCorps}</table:table-cell>
          <table:covered-table-cell/>
          <table:covered-table-cell/>
        </table:table-row>
      </table:table>
    </office:text>
  </office:body>
</office:document-content>`;

  const enc = new TextEncoder();
  const entries: EntreeZip[] = [
    { name: "mimetype", data: enc.encode(mimetype), compress: false },
    { name: "META-INF/manifest.xml", data: enc.encode(manifestXml), compress: true },
    { name: "meta.xml", data: enc.encode(metaXml), compress: true },
    { name: "styles.xml", data: enc.encode(stylesXml), compress: true },
    { name: "content.xml", data: enc.encode(contentXml), compress: true },
  ];
  if (watermarkJpg) {
    entries.push({ name: "Pictures/boulangix-watermark.jpg", data: watermarkJpg, compress: false });
  }
  return construireZip(entries);
}

function extraireCdcSecours(doc: DocumentModele): DonneesDocumentCDC {
  const sec = (n: string) =>
    doc.sections.find((s) => s.titre.startsWith(n))?.paragraphes?.join("\n") ?? "";
  return {
    nomProjet: doc.sousTitre,
    objet: sec("1."),
    justificationBesoin: "",
    anneeNotificationMarche: "",
    modifications: [],
    documentsReference: [],
    sigles: [],
    contexteBesoin: sec("4."),
    correspondants: sec("5."),
    rubriquesExigences: [],
    annexeSchemaDescription: "",
    annexeSchemaImageDataUrl: null,
    annexePlanningPhases: [],
  };
}

function genererCdcOdt(doc: DocumentModele, cdc: DonneesDocumentCDC): Uint8Array {
  const mimetype = "application/vnd.oasis.opendocument.text";
  const logoCellule = chargerLogoCdcCelluleJpg();
  const logoBoulangerie = chargerLogoCdcBoulangerieJpg();
  const schemaImg = decoderImageDataUrl(cdc.annexeSchemaImageDataUrl);
  const tableId = `CDC_${doc.reference.replace(/[^A-Za-z0-9_-]/g, "_")}`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${
    logoCellule
      ? `\n  <manifest:file-entry manifest:full-path="Pictures/cdc-logo-cellule.jpg" manifest:media-type="image/jpeg"/>`
      : ""
  }${
    logoBoulangerie
      ? `\n  <manifest:file-entry manifest:full-path="Pictures/cdc-logo-boulangerie.jpg" manifest:media-type="image/jpeg"/>`
      : ""
  }${
    schemaImg
      ? `\n  <manifest:file-entry manifest:full-path="Pictures/cdc-annexe1-schema.${schemaImg.ext}" manifest:media-type="${schemaImg.mime}"/>`
      : ""
  }
</manifest:manifest>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>CAHIER DES CHARGES (CDC) — ${xmlEscape(cdc.nomProjet.trim() || doc.titre)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>GIX Gestion ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.12cm" fo:line-height="115%"/>
      <style:text-properties style:font-name="Liberation Sans" fo:font-size="10.5pt" fo:color="#0f172a"/>
    </style:default-style>
    <text:outline-style style:name="Outline">
      <text:outline-level-style text:level="1" style:num-format="1" style:num-suffix=".">
        <style:list-level-properties text:list-level-position-and-space-mode="label-alignment">
          <style:list-level-label-alignment text:label-followed-by="space"/>
        </style:list-level-properties>
      </text:outline-level-style>
      <text:outline-level-style text:level="2" style:num-format="1" style:num-suffix="." text:display-levels="2">
        <style:list-level-properties text:list-level-position-and-space-mode="label-alignment">
          <style:list-level-label-alignment text:label-followed-by="space" fo:text-indent="0cm" fo:margin-left="0.5cm"/>
        </style:list-level-properties>
      </text:outline-level-style>
    </text:outline-style>
    <style:style style:name="CdcHeaderMention" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:padding="0.06cm" fo:border="0.06pt solid #ff420e" fo:margin-bottom="0.25cm"/>
      <style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#c9211e"/>
    </style:style>
    <style:style style:name="CdcFooterLeft" style:family="paragraph">
      <style:paragraph-properties fo:text-align="start" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="8.5pt" fo:color="#334155"/>
    </style:style>
    <style:style style:name="CdcFooterRight" style:family="paragraph">
      <style:paragraph-properties fo:text-align="end" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="8.5pt" fo:color="#334155"/>
    </style:style>
    <style:style style:name="CdcH1" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.45cm" fo:margin-bottom="0.16cm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:font-variant="small-caps" fo:color="#006699"/>
    </style:style>
    <style:style style:name="CdcH2" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.28cm" fo:margin-bottom="0.1cm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="CdcTocTitle" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.35cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold" fo:color="#006699"/>
    </style:style>
    <style:style style:name="CdcTocEntry1" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.12cm" fo:margin-bottom="0.08cm"/>
      <style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="CdcTocEntry2" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="0.7cm" fo:margin-bottom="0.06cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#334155"/>
    </style:style>
    <style:style style:name="CdcBody" style:family="paragraph">
      <style:paragraph-properties fo:text-align="justify" fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="CdcExi" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="0.8cm" fo:margin-bottom="0.1cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="CdcBullet" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="0.5cm" fo:margin-bottom="0.1cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="CdcBold" style:family="text">
      <style:text-properties fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="CdcItalic" style:family="text">
      <style:text-properties fo:font-style="italic"/>
    </style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1.27cm" fo:margin-bottom="1.55cm" fo:margin-left="2cm" fo:margin-right="2cm"/>
      <style:header-style>
        <style:header-footer-properties fo:min-height="0.85cm" fo:margin-bottom="0.25cm"/>
      </style:header-style>
      <style:footer-style>
        <style:header-footer-properties fo:min-height="0.6cm" fo:margin-top="0.25cm"/>
      </style:footer-style>
    </style:page-layout>
    <style:style style:name="CdcFooterTbl" style:family="table">
      <style:table-properties style:width="17cm" table:align="center" table:border-model="collapsing"/>
    </style:style>
    <style:style style:name="CdcFooterCol" style:family="table-column">
      <style:table-column-properties style:column-width="8.5cm"/>
    </style:style>
    <style:style style:name="CdcFooterCell" style:family="table-cell">
      <style:table-cell-properties fo:border="none" fo:padding="0cm" style:vertical-align="middle"/>
    </style:style>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pm1">
      <style:header>
        <text:p text:style-name="CdcHeaderMention">DIFFUSION RESTREINTE</text:p>
      </style:header>
      <style:footer>
        <table:table table:name="FooterCDC" table:style-name="CdcFooterTbl">
          <table:table-column table:style-name="CdcFooterCol"/>
          <table:table-column table:style-name="CdcFooterCol"/>
          <table:table-row>
            <table:table-cell table:style-name="CdcFooterCell"><text:p text:style-name="CdcFooterLeft">Cellule Boulanger</text:p></table:table-cell>
            <table:table-cell table:style-name="CdcFooterCell"><text:p text:style-name="CdcFooterRight">Page <text:page-number>1</text:page-number> sur <text:page-count>1</text:page-count></text:p></table:table-cell>
          </table:table-row>
        </table:table>
      </style:footer>
    </style:master-page>
  </office:master-styles>
</office:document-styles>`;

  const logosXml = [
    logoCellule
      ? `<draw:frame draw:style-name="CdcImgFrame" draw:name="LogoCellule" text:anchor-type="as-char" svg:width="3.2cm" svg:height="3.2cm" draw:z-index="0"><draw:image xlink:href="Pictures/cdc-logo-cellule.jpg" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`
      : "",
    logoBoulangerie
      ? `<draw:frame draw:style-name="CdcImgFrame" draw:name="LogoBoulangerie" text:anchor-type="as-char" svg:width="3.2cm" svg:height="3.2cm" draw:z-index="1"><draw:image xlink:href="Pictures/cdc-logo-boulangerie.jpg" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`
      : "",
  ]
    .filter(Boolean)
    .join(`<text:s text:c="3"/>`);

  const modRows = [...cdc.modifications];
  while (modRows.length < 3) {
    modRows.push({ indiceDate: "", descriptif: "", partiesConcernees: "" });
  }
  const modRowsXml = modRows
    .map(
      (m) =>
        `<table:table-row><table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellText">${xmlEscape(m.indiceDate)}</text:p></table:table-cell><table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellText">${xmlEscape(m.descriptif)}</text:p></table:table-cell><table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellText">${xmlEscape(m.partiesConcernees)}</text:p></table:table-cell></table:table-row>`,
    )
    .join("");

  const sigleRows = [...cdc.sigles];
  while (sigleRows.length < 3) {
    sigleRows.push({ sigle: "", signification: "" });
  }
  const sigleRowsXml = sigleRows
    .map(
      (s) =>
        `<table:table-row><table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellText">${xmlEscape(s.sigle)}</text:p></table:table-cell><table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellText">${xmlEscape(s.signification)}</text:p></table:table-cell></table:table-row>`,
    )
    .join("");

  const rubriquesXml = cdc.rubriquesExigences
    .map((rub, ri) => {
      const heading = `<text:h text:style-name="CdcH2" text:outline-level="2">${xmlEscape(rub.titre || `Rubrique ${ri + 1}`)}</text:h>`;
      const items = rub.exigences
        .map(
          (ex, ei) =>
            `<text:p text:style-name="CdcExi"><text:span text:style-name="CdcBold">Exi_item ${ri + 1}_${ei + 1} : (${xmlEscape(ex.priorite)})</text:span> ${xmlEscape(ex.description)}</text:p>`,
        )
        .join("");
      return heading + items;
    })
    .join("");

  const tocRubriquesXml = cdc.rubriquesExigences
    .map(
      (rub, ri) =>
        `<text:p text:style-name="CdcTocEntry2">6.${ri + 1}. ${xmlEscape(rub.titre || `Rubrique ${ri + 1}`)}</text:p>`,
    )
    .join("");

  const docsRefXml =
    cdc.documentsReference.length > 0
      ? cdc.documentsReference
          .map((d) => `<text:p text:style-name="CdcBullet">• ${xmlEscape(d)}</text:p>`)
          .join("")
      : `<text:p text:style-name="CdcBody">—</text:p>`;

  let schemaImgXml = "";
  if (schemaImg) {
    const maxWcm = 15.5;
    const maxHcm = 10.5;
    const ratio = schemaImg.width / Math.max(1, schemaImg.height);
    let wCm = maxWcm;
    let hCm = wCm / ratio;
    if (hCm > maxHcm) {
      hCm = maxHcm;
      wCm = hCm * ratio;
    }
    schemaImgXml = `<text:p text:style-name="CdcCenter"><draw:frame draw:style-name="CdcImgFrame" draw:name="Annexe1Schema" text:anchor-type="as-char" svg:width="${wCm.toFixed(2)}cm" svg:height="${hCm.toFixed(2)}cm"><draw:image xlink:href="Pictures/cdc-annexe1-schema.${schemaImg.ext}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>`;
  }

  const phasesXml =
    cdc.annexePlanningPhases.length > 0
      ? cdc.annexePlanningPhases
          .map(
            (ph) =>
              `<text:p text:style-name="CdcBody"><text:span text:style-name="CdcBold">${xmlEscape(ph.titre)}${ph.titre ? " : " : ""}</text:span>${xmlEscape(ph.description)}</text:p>`,
          )
          .join("")
      : `<text:p text:style-name="CdcBody">—</text:p>`;

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="CdcTbl17" style:family="table">
      <style:table-properties style:width="17cm" table:align="center" table:border-model="collapsing"/>
    </style:style>
    <style:style style:name="CdcCol85" style:family="table-column">
      <style:table-column-properties style:column-width="8.5cm"/>
    </style:style>
    <style:style style:name="CdcCol17" style:family="table-column">
      <style:table-column-properties style:column-width="17cm"/>
    </style:style>
    <style:style style:name="CdcColMod1" style:family="table-column">
      <style:table-column-properties style:column-width="4.5cm"/>
    </style:style>
    <style:style style:name="CdcColMod2" style:family="table-column">
      <style:table-column-properties style:column-width="6.5cm"/>
    </style:style>
    <style:style style:name="CdcColMod3" style:family="table-column">
      <style:table-column-properties style:column-width="6cm"/>
    </style:style>
    <style:style style:name="CdcColSig1" style:family="table-column">
      <style:table-column-properties style:column-width="6.8cm"/>
    </style:style>
    <style:style style:name="CdcColSig2" style:family="table-column">
      <style:table-column-properties style:column-width="10.2cm"/>
    </style:style>
    <style:style style:name="CdcColSign" style:family="table-column">
      <style:table-column-properties style:column-width="5.66cm"/>
    </style:style>
    <style:style style:name="CdcRowCoverLogos" style:family="table-row">
      <style:table-row-properties style:min-row-height="3.5cm"/>
    </style:style>
    <style:style style:name="CdcRowCoverEnt" style:family="table-row">
      <style:table-row-properties style:min-row-height="2.2cm"/>
    </style:style>
    <style:style style:name="CdcCellCover" style:family="table-cell">
      <style:table-cell-properties fo:border="0.75pt solid #000000" fo:padding="0.18cm" style:vertical-align="middle"/>
    </style:style>
    <style:style style:name="CdcCell" style:family="table-cell">
      <style:table-cell-properties fo:border="0.75pt solid #000000" fo:padding="0.12cm" style:vertical-align="middle"/>
    </style:style>
    <style:style style:name="CdcCellNoBorder" style:family="table-cell">
      <style:table-cell-properties fo:border="none" fo:padding="0.12cm" style:vertical-align="top"/>
    </style:style>
    <style:style style:name="CdcTitleBoxCell" style:family="table-cell">
      <style:table-cell-properties fo:border="0.75pt solid #000000" fo:padding="0.45cm" style:vertical-align="middle"/>
    </style:style>
    <style:style style:name="CdcImgFrame" style:family="graphic">
      <style:graphic-properties fo:margin="0cm"/>
    </style:style>
    <style:style style:name="CdcCenter" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0.15cm" fo:margin-bottom="0.15cm"/>
    </style:style>
    <style:style style:name="CdcRightBold" style:family="paragraph">
      <style:paragraph-properties fo:text-align="end" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="13pt" fo:font-weight="bold" fo:color="#000000"/>
    </style:style>
    <style:style style:name="CdcOrgTitle" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.06cm"/>
      <style:text-properties fo:font-size="11pt" fo:font-weight="bold" fo:color="#000000"/>
    </style:style>
    <style:style style:name="CdcOrgSub" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="10.5pt" fo:color="#000000"/>
    </style:style>
    <style:style style:name="CdcBoxMainTitle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.3cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold" fo:color="#000000"/>
    </style:style>
    <style:style style:name="CdcBoxProjectTitle" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold" fo:color="#000000"/>
    </style:style>
    <style:style style:name="CdcCellHeader" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.04cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#000000"/>
    </style:style>
    <style:style style:name="CdcCellText" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.04cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#000000"/>
    </style:style>
    <style:style style:name="CdcSpacer" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.25cm"/>
    </style:style>
    <style:style style:name="CdcPageMention" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0.4cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="9.5pt" fo:font-style="italic" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="CdcPageBreak" style:family="paragraph">
      <style:paragraph-properties fo:break-before="page" fo:margin-bottom="0.25cm"/>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold" fo:color="#006699"/>
    </style:style>
    <style:style style:name="CdcH1Break" style:family="paragraph" style:parent-style-name="CdcH1">
      <style:paragraph-properties fo:break-before="page" fo:margin-top="0.1cm" fo:margin-bottom="0.16cm" fo:keep-with-next="always"/>
    </style:style>
    <style:style style:name="CdcSignTitle" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.5cm" fo:margin-bottom="0.25cm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="10.5pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="CdcSignCentre" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.08cm"/>
      <style:text-properties fo:font-size="10pt"/>
    </style:style>
    <style:style style:name="CdcSignCentreBold" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.08cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-weight="bold"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      <table:table table:name="${xmlEscape(tableId)}" table:style-name="CdcTbl17">
        <table:table-column table:style-name="CdcCol85"/>
        <table:table-column table:style-name="CdcCol85"/>
        <table:table-row table:style-name="CdcRowCoverLogos">
          <table:table-cell table:style-name="CdcCellCover" office:value-type="string"><text:p text:style-name="CdcCenter">${logosXml}</text:p></table:table-cell>
          <table:table-cell table:style-name="CdcCellCover" office:value-type="string"><text:p text:style-name="CdcRightBold">Boulangerie</text:p></table:table-cell>
        </table:table-row>
      </table:table>
      <text:p text:style-name="CdcSpacer"/>
      <table:table table:name="Tableau2" table:style-name="CdcTbl17">
        <table:table-column table:style-name="CdcCol85"/>
        <table:table-column table:style-name="CdcCol85"/>
        <table:table-row table:style-name="CdcRowCoverEnt">
          <table:table-cell table:style-name="CdcCellCover" office:value-type="string"><text:p text:style-name="CdcCellText"/></table:table-cell>
          <table:table-cell table:style-name="CdcCellCover" office:value-type="string"><text:p text:style-name="CdcOrgTitle">Groupe Boulanger</text:p><text:p text:style-name="CdcOrgSub">Boulangerie Innovation Prospective</text:p></table:table-cell>
        </table:table-row>
      </table:table>
      <text:p text:style-name="CdcSpacer"/>
      <table:table table:name="EncadreTitreCDC" table:style-name="CdcTbl17">
        <table:table-column table:style-name="CdcCol17"/>
        <table:table-row>
          <table:table-cell table:style-name="CdcTitleBoxCell" office:value-type="string">
            <text:p text:style-name="CdcBoxMainTitle">CAHIER DES CHARGES (CDC)</text:p>
            <text:p text:style-name="CdcBoxProjectTitle">${xmlEscape(cdc.nomProjet.trim() || "NOM DU PROJET")}</text:p>
          </table:table-cell>
        </table:table-row>
      </table:table>
      <text:p text:style-name="CdcSpacer"/>
      <table:table table:name="Tableau4" table:style-name="CdcTbl17">
        <table:table-column table:style-name="CdcCol17"/>
        <table:table-row>
          <table:table-cell table:style-name="CdcCell" office:value-type="string">
            <text:p text:style-name="CdcCellHeader">Objet :</text:p>
            ${paragraphesXml(cdc.objet, "CdcCellText")}
          </table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:table-cell table:style-name="CdcCell" office:value-type="string">
            <text:p text:style-name="CdcCellHeader">Justification du besoin :</text:p>
            ${paragraphesXml(cdc.justificationBesoin, "CdcCellText")}
          </table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:table-cell table:style-name="CdcCell" office:value-type="string">
            <text:p text:style-name="CdcCellHeader">Année prévue pour la notification du marché : <text:span text:style-name="CdcCellText">${xmlEscape(cdc.anneeNotificationMarche || "—")}</text:span></text:p>
          </table:table-cell>
        </table:table-row>
      </table:table>
      <text:p text:style-name="CdcSpacer"/>
      <table:table table:name="Tableau5" table:style-name="CdcTbl17">
        <table:table-column table:style-name="CdcColMod1"/>
        <table:table-column table:style-name="CdcColMod2"/>
        <table:table-column table:style-name="CdcColMod3"/>
        <table:table-row>
          <table:table-cell table:style-name="CdcCell" table:number-columns-spanned="3" office:value-type="string"><text:p text:style-name="CdcCellHeader">Modifications successives</text:p></table:table-cell>
          <table:covered-table-cell/>
          <table:covered-table-cell/>
        </table:table-row>
        <table:table-row>
          <table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellHeader">Indice et date</text:p></table:table-cell>
          <table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellHeader">Descriptif des évolutions</text:p></table:table-cell>
          <table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellHeader">Parties concernées</text:p></table:table-cell>
        </table:table-row>
        ${modRowsXml}
      </table:table>
      <text:p text:style-name="CdcPageMention">Le présent document comprend <text:page-count style:num-format="1">4</text:page-count> pages, y compris celle-ci, numérotées de 1 à <text:page-count style:num-format="1">4</text:page-count>.</text:p>

      <text:p text:style-name="CdcPageBreak"/>
      <text:table-of-content text:name="Table des matières">
        <text:table-of-content-source text:outline-level="2">
          <text:index-title-template text:style-name="CdcTocTitle">Table des matières</text:index-title-template>
        </text:table-of-content-source>
        <text:index-body>
          <text:index-title text:name="Table des matières_Head"><text:p text:style-name="CdcTocTitle">Table des matières</text:p></text:index-title>
          <text:p text:style-name="CdcTocEntry1">1. Objet</text:p>
          <text:p text:style-name="CdcTocEntry1">2. Principaux documents de référence</text:p>
          <text:p text:style-name="CdcTocEntry1">3. Terminologie, sigles et abréviations</text:p>
          <text:p text:style-name="CdcTocEntry1">4. Contexte du besoin</text:p>
          <text:p text:style-name="CdcTocEntry1">5. Correspondants</text:p>
          <text:p text:style-name="CdcTocEntry1">6. Exigences techniques</text:p>
          ${tocRubriquesXml}
          <text:p text:style-name="CdcTocEntry1">7. Annexes</text:p>
          <text:p text:style-name="CdcTocEntry2">7.1. Annexe 1 : Schéma générique.</text:p>
          <text:p text:style-name="CdcTocEntry2">7.2. Annexe 2 : Planning prévisionnel</text:p>
        </text:index-body>
      </text:table-of-content>

      <text:h text:style-name="CdcH1Break" text:outline-level="1">Objet</text:h>
      ${paragraphesXml(cdc.objet, "CdcBody")}

      <text:h text:style-name="CdcH1" text:outline-level="1">Principaux documents de référence</text:h>
      ${docsRefXml}

      <text:h text:style-name="CdcH1" text:outline-level="1">Terminologie, sigles et abréviations</text:h>
      <table:table table:name="Tableau3" table:style-name="CdcTbl17">
        <table:table-column table:style-name="CdcColSig1"/>
        <table:table-column table:style-name="CdcColSig2"/>
        <table:table-row>
          <table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellHeader">Sigle</text:p></table:table-cell>
          <table:table-cell table:style-name="CdcCell" office:value-type="string"><text:p text:style-name="CdcCellHeader">Signification</text:p></table:table-cell>
        </table:table-row>
        ${sigleRowsXml}
      </table:table>

      <text:h text:style-name="CdcH1" text:outline-level="1">Contexte du besoin</text:h>
      ${paragraphesXml(cdc.contexteBesoin, "CdcBody")}

      <text:h text:style-name="CdcH1" text:outline-level="1">Correspondants</text:h>
      ${paragraphesXml(cdc.correspondants, "CdcBody")}

      <text:h text:style-name="CdcH1" text:outline-level="1">Exigences techniques</text:h>
      <text:p text:style-name="CdcBody">Les exigences sont à considérer et définies comme suit :</text:p>
      <text:p text:style-name="CdcBullet">• <text:span text:style-name="CdcBold">Primordial (P)</text:span> : c’est le noyau dur des exigences qui correspond au besoin prioritaire du système à réaliser ; leur satisfaction est obligatoire.</text:p>
      <text:p text:style-name="CdcBullet">• <text:span text:style-name="CdcBold">Souhaitable (S)</text:span> : ce niveau est affecté aux exigences correspondant au besoin que le système est destiné à remplir de manière occasionnelle et qu’il serait intéressant de réaliser si leur impact, en particulier financier, est acceptable ; leur satisfaction est facultative mais fait l’objet d’une évaluation. Les exigences en S pourront faire l’objet d’un avenant si nécessaire.</text:p>
      ${rubriquesXml}

      <text:h text:style-name="CdcH1" text:outline-level="1">Annexes</text:h>
      <text:h text:style-name="CdcH2" text:outline-level="2">Annexe 1 : Schéma générique.</text:h>
      ${cdc.annexeSchemaDescription ? paragraphesXml(cdc.annexeSchemaDescription, "CdcBody") : !schemaImg ? `<text:p text:style-name="CdcBody">—</text:p>` : ""}
      ${schemaImgXml}

      <text:h text:style-name="CdcH2" text:outline-level="2">Annexe 2 : Planning prévisionnel</text:h>
      ${phasesXml}

      <text:p text:style-name="CdcSignTitle">Lu et approuvé,</text:p>
      <table:table table:name="Tableau6" table:style-name="CdcTbl17">
        <table:table-column table:style-name="CdcColSign"/>
        <table:table-column table:style-name="CdcColSign"/>
        <table:table-column table:style-name="CdcColSign"/>
        <table:table-row>
          <table:table-cell table:style-name="CdcCellNoBorder" office:value-type="string"><text:p text:style-name="CdcSignCentre">À ..........................., le ................</text:p></table:table-cell>
          <table:table-cell table:style-name="CdcCellNoBorder" office:value-type="string"><text:p text:style-name="CdcSignCentre">À Versailles, le</text:p></table:table-cell>
          <table:table-cell table:style-name="CdcCellNoBorder" office:value-type="string"><text:p text:style-name="CdcSignCentre">À VERSAILLES, le ................</text:p></table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:table-cell table:style-name="CdcCellNoBorder" office:value-type="string">
            <text:p text:style-name="CdcSignCentre">Monsieur l’industriel</text:p>
          </table:table-cell>
          <table:table-cell table:style-name="CdcCellNoBorder" office:value-type="string">
            <text:p text:style-name="CdcSignCentre">Le Polytechnicien</text:p>
            <text:p text:style-name="CdcSignCentreBold">Zev HAMERLYNCK</text:p>
            <text:p text:style-name="CdcSignCentre">commandant la Division Technique Boulanger</text:p>
          </table:table-cell>
          <table:table-cell table:style-name="CdcCellNoBorder" office:value-type="string">
            <text:p text:style-name="CdcSignCentre">Le Polytechnicien</text:p>
            <text:p text:style-name="CdcSignCentreBold">Samuel LELOUCH</text:p>
            <text:p text:style-name="CdcSignCentre">commandant Boulanger</text:p>
            <text:p text:style-name="CdcSignCentre">Représentant du pouvoir adjudicateur</text:p>
          </table:table-cell>
        </table:table-row>
      </table:table>
    </office:text>
  </office:body>
</office:document-content>`;

  const enc = new TextEncoder();
  const entries: EntreeZip[] = [
    { name: "mimetype", data: enc.encode(mimetype), compress: false },
    { name: "META-INF/manifest.xml", data: enc.encode(manifestXml), compress: true },
    { name: "meta.xml", data: enc.encode(metaXml), compress: true },
    { name: "styles.xml", data: enc.encode(stylesXml), compress: true },
    { name: "content.xml", data: enc.encode(contentXml), compress: true },
  ];
  if (logoCellule) {
    entries.push({ name: "Pictures/cdc-logo-cellule.jpg", data: logoCellule, compress: false });
  }
  if (logoBoulangerie) {
    entries.push({ name: "Pictures/cdc-logo-boulangerie.jpg", data: logoBoulangerie, compress: false });
  }
  if (schemaImg) {
    entries.push({ name: `Pictures/cdc-annexe1-schema.${schemaImg.ext}`, data: schemaImg.data, compress: false });
  }
  return construireZip(entries);
}

/**
 * Génère un document OpenDocument Text (.odt) compatible LibreOffice Writer.
 * Pour la STB et le CDC, génère fidèlement leurs gabarits officiels Boulangi'X.
 */
export function genererOdt(doc: DocumentModele): Uint8Array {
  const estStb = Boolean(doc.stbOfficiel) || doc.type === TypeDocumentGenere.STB;
  if (estStb) {
    return genererStbOdt(doc, doc.stbOfficiel ?? extraireStbSecours(doc));
  }
  const estCdc = Boolean(doc.cdcOfficiel) || doc.type === TypeDocumentGenere.CDC;
  if (estCdc) {
    return genererCdcOdt(doc, doc.cdcOfficiel ?? extraireCdcSecours(doc));
  }

  const mimetype = "application/vnd.oasis.opendocument.text";

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(doc.titre)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>GIX Gestion ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.14cm"/>
      <style:text-properties style:font-name="Liberation Sans" fo:font-size="10pt" fo:color="#1e293b"/>
    </style:default-style>
    <style:style style:name="TitleBanner" style:family="paragraph">
      <style:paragraph-properties fo:background-color="#1e3a5f" fo:padding="0.35cm" fo:margin-bottom="0.2cm"/>
      <style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#ffffff"/>
    </style:style>
    <style:style style:name="SubTitle" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.25cm"/>
      <style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#475569"/>
    </style:style>
    <style:style style:name="SectionHeading" style:family="paragraph">
      <style:paragraph-properties fo:background-color="#e8eef7" fo:padding="0.14cm" fo:margin-top="0.35cm" fo:margin-bottom="0.18cm" fo:border-left="0.1cm solid #1e3a5f"/>
      <style:text-properties fo:font-size="11.5pt" fo:font-weight="bold" fo:color="#1e3a5f"/>
    </style:style>
    <style:style style:name="FieldLabel" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.12cm" fo:margin-bottom="0.03cm"/>
      <style:text-properties fo:font-size="9.5pt" fo:font-weight="bold" fo:color="#334155"/>
    </style:style>
    <style:style style:name="Body" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="Callout" style:family="paragraph">
      <style:paragraph-properties fo:background-color="#fef2f2" fo:border="0.04cm solid #dc2626" fo:padding="0.25cm" fo:margin-bottom="0.25cm"/>
      <style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#991b1b"/>
    </style:style>
    <style:style style:name="TableHeader" style:family="paragraph">
      <style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#ffffff"/>
    </style:style>
    <style:style style:name="TableCell" style:family="paragraph">
      <style:text-properties fo:font-size="9pt" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="FooterNote" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.5cm" fo:border-top="0.02cm solid #cbd5e1" fo:padding-top="0.15cm"/>
      <style:text-properties fo:font-size="8.5pt" fo:color="#64748b"/>
    </style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pm1">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1.8cm" fo:margin-bottom="1.8cm" fo:margin-left="1.8cm" fo:margin-right="1.8cm"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pm1"/>
  </office:master-styles>
</office:document-styles>`;

  const parts: string[] = [];
  parts.push(`<text:p text:style-name="TitleBanner">${xmlEscape(doc.titre)}</text:p>`);
  parts.push(
    `<text:p text:style-name="SubTitle">${xmlEscape(doc.sousTitre)} · Réf. ${xmlEscape(doc.reference)} · ${xmlEscape(doc.dateGeneration)}${doc.badgeStatut ? ` · Statut : ${xmlEscape(doc.badgeStatut)}` : ""}</text:p>`,
  );

  if (doc.avertissement) {
    parts.push(
      `<text:p text:style-name="Callout">${xmlEscape(doc.avertissement.titre)} — ${xmlEscape(doc.avertissement.texte)}</text:p>`,
    );
  }

  if (doc.metadonnees.length > 0) {
    parts.push(`<table:table table:name="Metadonnees" table:style-name="StdTable"><table:table-column/><table:table-column/>`);
    for (const m of doc.metadonnees) {
      parts.push(
        `<table:table-row><table:table-cell table:style-name="CellMeta"><text:p text:style-name="FieldLabel">${xmlEscape(m.label)}</text:p></table:table-cell><table:table-cell table:style-name="CellStd"><text:p text:style-name="Body">${xmlEscape(m.valeur)}</text:p></table:table-cell></table:table-row>`,
      );
    }
    parts.push(`</table:table>`);
  }

  for (const [si, sec] of doc.sections.entries()) {
    parts.push(`<text:p text:style-name="SectionHeading">${xmlEscape(sec.titre)}</text:p>`);
    for (const p of sec.paragraphes ?? []) {
      parts.push(paragraphesXml(p, "Body"));
    }
    for (const ch of sec.champs ?? []) {
      parts.push(`<text:p text:style-name="FieldLabel">${xmlEscape(ch.label)}</text:p>`);
      parts.push(paragraphesXml(ch.valeur, "Body"));
    }
    if (sec.tableau && sec.tableau.entetes.length > 0) {
      const cols = sec.tableau.entetes.map(() => `<table:table-column/>`).join("");
      const hdr = sec.tableau.entetes
        .map((h) => `<table:table-cell table:style-name="CellHdr"><text:p text:style-name="TableHeader">${xmlEscape(h)}</text:p></table:table-cell>`)
        .join("");
      const rows = sec.tableau.lignes
        .map(
          (r) =>
            `<table:table-row>${r
              .map(
                (c) => `<table:table-cell table:style-name="CellStd">${paragraphesXml(c, "TableCell")}</table:table-cell>`,
              )
              .join("")}</table:table-row>`,
        )
        .join("");
      parts.push(`<table:table table:name="Table_${si}" table:style-name="StdTable">${cols}<table:table-row>${hdr}</table:table-row>${rows}</table:table>`);
    }
  }

  parts.push(`<text:p text:style-name="FooterNote">${xmlEscape(doc.piedDePage)}</text:p>`);

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="StdTable" style:family="table">
      <style:table-properties table:align="margins" fo:margin-bottom="0.25cm"/>
    </style:style>
    <style:style style:name="CellHdr" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#1e3a5f" fo:border="0.02cm solid #cbd5e1" fo:padding="0.12cm"/>
    </style:style>
    <style:style style:name="CellMeta" style:family="table-cell">
      <style:table-cell-properties fo:background-color="#f1f5f9" fo:border="0.02cm solid #cbd5e1" fo:padding="0.12cm"/>
    </style:style>
    <style:style style:name="CellStd" style:family="table-cell">
      <style:table-cell-properties fo:border="0.02cm solid #cbd5e1" fo:padding="0.12cm"/>
    </style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      ${parts.join("\n      ")}
    </office:text>
  </office:body>
</office:document-content>`;

  const enc = new TextEncoder();
  return construireZip([
    // Exigence ODF : "mimetype" en toute première entrée et NON compressée.
    { name: "mimetype", data: enc.encode(mimetype), compress: false },
    { name: "META-INF/manifest.xml", data: enc.encode(manifestXml), compress: true },
    { name: "meta.xml", data: enc.encode(metaXml), compress: true },
    { name: "styles.xml", data: enc.encode(stylesXml), compress: true },
    { name: "content.xml", data: enc.encode(contentXml), compress: true },
  ]);
}
