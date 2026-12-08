import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TypeDocumentGenere } from "@/domain";
import type { DocumentModele, DonneesDocumentSTB } from "@/lib/documents/types";
import { construireZip, xmlEscape, type EntreeZip } from "./zip-odf";

let cacheWatermarkJpg: Buffer | null | undefined;

function chargerWatermarkJpg(): Buffer | null {
  if (cacheWatermarkJpg !== undefined) return cacheWatermarkJpg;
  try {
    const chemin = path.join(process.cwd(), "src/server/documents/templates/boulangix-watermark-pdf.jpg");
    cacheWatermarkJpg = readFileSync(chemin);
  } catch {
    cacheWatermarkJpg = null;
  }
  return cacheWatermarkJpg;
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

/**
 * Génère un document OpenDocument Text (.odt) compatible LibreOffice Writer.
 * Pour la STB, génère fidèlement le gabarit officiel (tableau bleu #2a6099, filigrane centré et mentions DIFFUSION RESTREINTE).
 */
export function genererOdt(doc: DocumentModele): Uint8Array {
  const estStb = Boolean(doc.stbOfficiel) || doc.type === TypeDocumentGenere.STB;
  if (estStb) {
    return genererStbOdt(doc, doc.stbOfficiel ?? extraireStbSecours(doc));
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
