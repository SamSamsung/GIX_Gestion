import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { BlocCCAP, DocumentModele, DonneesDocumentCCAP, SegmentCCAP } from "@/lib/documents/types";
import { chargerImageConfig } from "./assets";
import { construireZip, xmlEscape, type EntreeZip } from "./zip-odf";

/**
 * Génère le CCAP valant acte d'engagement au format LibreOffice Writer (.odt),
 * fidèle à `CCAP_VALANT_BOULANGIX.odt` : couverture, sommaire (table des matières LibreOffice),
 * 24 articles numérotés « ARTICLE N. » en bleu, pied de page « Marché n° … / p / N ».
 */
export function genererCcapOdt(doc: DocumentModele, ccap: DonneesDocumentCCAP): Uint8Array {
  const cfg = obtenirConfigCellule(doc.celluleId);
  const c = CONFIG_ORGANISATION.ccap;
  const bleu = c.couleurs.bleu;
  const mimetype = "application/vnd.oasis.opendocument.text";

  const logo = chargerImageConfig(c.logoWeb) ?? chargerImageConfig(c.logoPdf);
  const logoHref = logo ? `Pictures/ccap-logo.${logo.ext}` : "";
  const logoH = 2.6;
  const logoW = logo ? (logo.width / Math.max(1, logo.height)) * logoH : 0;

  /** Échappe un texte en conservant les espaces multiples. */
  const esc = (s: string) => xmlEscape(s).replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`);
  const segs = (segments: SegmentCCAP[]) =>
    segments
      .map((s) => {
        const style = s.manquant ? (s.gras ? "CcapManquantG" : "CcapManquant") : s.gras ? "CcapGras" : s.italique ? "CcapItalique" : "";
        return style ? `<text:span text:style-name="${style}">${esc(s.t)}</text:span>` : esc(s.t);
      })
      .join("");
  const p = (style: string, contenu: string) => `<text:p text:style-name="${style}">${contenu}</text:p>`;
  const cellule = (style: string, contenu: string) =>
    `<table:table-cell table:style-name="${style}" office:value-type="string">${contenu}</table:table-cell>`;

  let nTableau = 0;
  const bloc = (b: BlocCCAP): string => {
    switch (b.type) {
      case "p":
        return p(b.retrait ? "CcapRetrait" : b.italique ? "CcapCorpsItal" : "CcapCorps", segs(b.segments));
      case "puces":
        return `<text:list text:style-name="CcapPuces">${b.items
          .map((it) => `<text:list-item>${p("CcapPuce", segs(it))}</text:list-item>`)
          .join("")}</text:list>`;
      case "numeros":
        return `<text:list text:style-name="CcapNumeros">${b.items
          .map((it) => `<text:list-item>${p("CcapPuce", segs(it))}</text:list-item>`)
          .join("")}</text:list>`;
      case "tableau": {
        nTableau += 1;
        const nom = `CcapTableau${nTableau}`;
        const colonnes = b.largeurs
          .map((l, i) => `<table:table-column table:style-name="${nom}.${String.fromCharCode(65 + i)}"/>`)
          .join("");
        const styleCol = b.largeurs
          .map(
            (l, i) =>
              `<style:style style:name="${nom}.${String.fromCharCode(65 + i)}" style:family="table-column"><style:table-column-properties style:column-width="${(l * 18).toFixed(2)}cm"/></style:style>`,
          )
          .join("");
        stylesTableaux.push(styleCol);
        const entete = b.entetes
          ? `<table:table-header-rows><table:table-row>${b.entetes.map((e) => cellule("CcapCell", p("CcapCellGras", esc(e)))).join("")}</table:table-row></table:table-header-rows>`
          : "";
        const lignes = b.lignes
          .map((l, li) => {
            const gras = b.derniereLigneGras && li === b.lignes.length - 1;
            return `<table:table-row>${l
              .map((v, ci) => {
                const droite = b.alignDroite?.includes(ci);
                return cellule("CcapCell", p(gras ? (droite ? "CcapCellGrasD" : "CcapCellGras") : droite ? "CcapCellD" : "CcapCellTxt", esc(v)));
              })
              .join("")}</table:table-row>`;
          })
          .join("");
        return `<table:table table:name="${nom}" table:style-name="CcapTbl">${colonnes}${entete}${lignes}</table:table>${p("CcapCorps", "")}`;
      }
      case "cases":
        return [
          p("CcapRetrait", `${b.valeur === "non" ? "☒" : "☐"} NON`),
          p("CcapRetrait", `${b.valeur === "oui" ? "☒" : "☐"} OUI`),
        ].join("");
    }
  };
  const stylesTableaux: string[] = [];

  const articlesXml = ccap.articles
    .map((a, i) => {
      const titre = `<text:h text:style-name="${i === 0 ? "CcapH1Saut" : "CcapH1"}" text:outline-level="1">ARTICLE ${a.numero}.<text:tab/>${esc(a.titre)}</text:h>`;
      const sousXml = a.sousArticles
        .map(
          (s) =>
            `<text:h text:style-name="CcapH2" text:outline-level="2">${esc(`${s.numero} - ${s.titre}`)}</text:h>${s.blocs.map(bloc).join("")}`,
        )
        .join("");
      return titre + a.blocs.map(bloc).join("") + sousXml;
    })
    .join("");

  const annexes = [...ccap.annexes];
  while (annexes.length < 5) annexes.push({ intitule: "", libelle: [] });
  const annexesXml = `<table:table table:name="CcapAnnexes" table:style-name="CcapTblAnnexes">
    <table:table-column table:style-name="CcapAnnexes.A"/><table:table-column table:style-name="CcapAnnexes.B"/>
    ${annexes
      .map((a) => `<table:table-row>${cellule("CcapCell", p("CcapCellTxt", esc(a.intitule)))}${cellule("CcapCell", p("CcapCellTxt", segs(a.libelle)))}</table:table-row>`)
      .join("")}
  </table:table>`;

  const sommaireXml = `<text:table-of-content text:style-name="CcapSect" text:protected="false" text:name="Sommaire">
    <text:table-of-content-source text:outline-level="1" text:use-index-marks="false">
      <text:index-title-template text:style-name="CcapSommaireTitre">SOMMAIRE</text:index-title-template>
      <text:table-of-content-entry-template text:outline-level="1" text:style-name="CcapToc1">
        <text:index-entry-chapter/><text:index-entry-text/><text:index-entry-tab-stop style:type="right" style:leader-char="."/><text:index-entry-page-number/>
      </text:table-of-content-entry-template>
    </text:table-of-content-source>
    <text:index-body>
      <text:index-title text:style-name="CcapSect" text:name="Sommaire_Head">${p("CcapSommaireTitre", "SOMMAIRE")}</text:index-title>
      ${ccap.articles
        .map((a) => p("CcapToc1", `ARTICLE ${a.numero}.<text:tab/>${esc(a.titre)}<text:tab/>`))
        .join("")}
    </text:index-body>
  </text:table-of-content>`;

  const piedXml = (premier: boolean) => `<table:table table:name="CcapPied${premier ? "1" : ""}" table:style-name="CcapTblPied">
      <table:table-column table:style-name="CcapPied.A"/><table:table-column table:style-name="CcapPied.B"/>
      <table:table-row>
        <table:table-cell table:style-name="CcapPiedCellA" office:value-type="string"><text:p text:style-name="CcapPiedTxt">Marché n°<text:span text:style-name="CcapPiedGras">${esc(ccap.numeroMarche)}</text:span><text:tab/>${esc(c.titre)}</text:p></table:table-cell>
        <table:table-cell table:style-name="CcapPiedCellB" office:value-type="string"><text:p text:style-name="CcapPiedNum"><text:page-number text:select-page="current">1</text:page-number> / <text:page-count>18</text:page-count></text:p></table:table-cell>
      </table:table-row>
    </table:table>`;

  const fontes = `<office:font-face-decls>
    <style:font-face style:name="Marianne" svg:font-family="Marianne" style:font-family-generic="swiss" style:font-pitch="variable"/>
    <style:font-face style:name="Liberation Sans" svg:font-family="&apos;Liberation Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
    <style:font-face style:name="OpenSymbol" svg:font-family="OpenSymbol" style:font-pitch="variable" style:font-charset="x-symbol"/>
  </office:font-face-decls>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(`CCAP — ${ccap.titreProjet}`)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>${xmlEscape(cfg.identite.nomApplication)} ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const ns = `xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0" office:version="1.2"`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles ${ns}>
  ${fontes}
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:line-height="115%" fo:margin-bottom="0.18cm"/>
      <style:text-properties style:font-name="Marianne" fo:font-size="10pt" fo:color="#000000" fo:language="fr" fo:country="FR"/>
    </style:default-style>
    <style:style style:name="Standard" style:family="paragraph" style:class="text"/>
    <style:style style:name="CcapCorps" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:text-align="justify" fo:margin-top="0.1cm" fo:margin-bottom="0.18cm"/>
    </style:style>
    <style:style style:name="CcapH1" style:family="paragraph" style:parent-style-name="Standard" style:default-outline-level="1">
      <style:paragraph-properties fo:margin-top="0.4cm" fo:margin-bottom="0.3cm" fo:keep-with-next="always">
        <style:tab-stops><style:tab-stop style:position="2.6cm"/></style:tab-stops>
      </style:paragraph-properties>
      <style:text-properties fo:font-size="14pt" fo:font-weight="bold" fo:color="${bleu}"/>
    </style:style>
    <style:style style:name="CcapH2" style:family="paragraph" style:parent-style-name="Standard" style:default-outline-level="2">
      <style:paragraph-properties fo:margin-left="1.2cm" fo:margin-top="0.3cm" fo:margin-bottom="0.15cm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="13pt"/>
    </style:style>
    <style:style style:name="CcapToc1" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-bottom="0.12cm">
        <style:tab-stops><style:tab-stop style:position="2.3cm"/><style:tab-stop style:position="18cm" style:type="right" style:leader-style="dotted" style:leader-text="."/></style:tab-stops>
      </style:paragraph-properties>
    </style:style>
    <style:style style:name="CcapSommaireTitre" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-bottom="0.5cm"/>
      <style:text-properties fo:font-size="16pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="CcapPiedTxt" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-bottom="0cm"><style:tab-stops><style:tab-stop style:position="7.5cm"/></style:tab-stops></style:paragraph-properties>
      <style:text-properties fo:font-size="7pt" fo:color="${bleu}"/>
    </style:style>
    <style:style style:name="CcapPiedNum" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="7pt" fo:color="#ffffff"/>
    </style:style>
    <style:style style:name="CcapPiedGras" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="CcapPage">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1cm" fo:margin-bottom="1cm" fo:margin-left="1.5cm" fo:margin-right="1.5cm"/>
      <style:footer-style><style:header-footer-properties fo:min-height="0.6cm" fo:margin-top="0.4cm"/></style:footer-style>
    </style:page-layout>
    <style:style style:name="CcapTblPied" style:family="table"><style:table-properties style:width="18cm" table:align="margins"/></style:style>
    <style:style style:name="CcapPied.A" style:family="table-column"><style:table-column-properties style:column-width="15.5cm"/></style:style>
    <style:style style:name="CcapPied.B" style:family="table-column"><style:table-column-properties style:column-width="2.5cm"/></style:style>
    <style:style style:name="CcapPiedCellA" style:family="table-cell"><style:table-cell-properties fo:border="none" fo:padding="0.05cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="CcapPiedCellB" style:family="table-cell"><style:table-cell-properties fo:background-color="${bleu}" fo:border="none" fo:padding="0.05cm" style:vertical-align="middle"/></style:style>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="CcapPage">
      <style:footer>${piedXml(false)}</style:footer>
    </style:master-page>
  </office:master-styles>
</office:document-styles>`;

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content ${ns}>
  ${fontes}
  <office:automatic-styles>
    <style:style style:name="CcapH1Saut" style:family="paragraph" style:parent-style-name="CcapH1"><style:paragraph-properties fo:break-before="page"/></style:style>
    <style:style style:name="CcapCorpsItal" style:family="paragraph" style:parent-style-name="CcapCorps"><style:text-properties fo:font-style="italic"/></style:style>
    <style:style style:name="CcapRetrait" style:family="paragraph" style:parent-style-name="CcapCorps"><style:paragraph-properties fo:margin-left="1cm" fo:margin-top="0cm" fo:margin-bottom="0.05cm"/></style:style>
    <style:style style:name="CcapPuce" style:family="paragraph" style:parent-style-name="CcapCorps"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0.08cm"/></style:style>
    <style:style style:name="CcapCellTxt" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-bottom="0cm"/></style:style>
    <style:style style:name="CcapCellD" style:family="paragraph" style:parent-style-name="CcapCellTxt"><style:paragraph-properties fo:text-align="end"/></style:style>
    <style:style style:name="CcapCellGras" style:family="paragraph" style:parent-style-name="CcapCellTxt"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="CcapCellGrasD" style:family="paragraph" style:parent-style-name="CcapCellGras"><style:paragraph-properties fo:text-align="end"/></style:style>
    <style:style style:name="CcapGras" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="CcapItalique" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
    <style:style style:name="CcapManquant" style:family="text"><style:text-properties fo:background-color="${c.couleurs.aCompleter}"/></style:style>
    <style:style style:name="CcapManquantG" style:family="text"><style:text-properties fo:font-weight="bold" fo:background-color="${c.couleurs.aCompleter}"/></style:style>
    <style:style style:name="CcapTbl" style:family="table"><style:table-properties style:width="18cm" table:align="margins" fo:margin-top="0.1cm" fo:margin-bottom="0.1cm"/></style:style>
    <style:style style:name="CcapTblAnnexes" style:family="table"><style:table-properties style:width="16cm" table:align="center"/></style:style>
    <style:style style:name="CcapAnnexes.A" style:family="table-column"><style:table-column-properties style:column-width="2.8cm"/></style:style>
    <style:style style:name="CcapAnnexes.B" style:family="table-column"><style:table-column-properties style:column-width="13.2cm"/></style:style>
    <style:style style:name="CcapCell" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid #000000" fo:padding="0.08cm"/></style:style>
    ${stylesTableaux.join("\n    ")}
    <style:style style:name="CcapTblCouv" style:family="table"><style:table-properties style:width="18cm" table:align="margins" fo:margin-top="0.4cm"/></style:style>
    <style:style style:name="CcapCouv.A" style:family="table-column"><style:table-column-properties style:column-width="5cm"/></style:style>
    <style:style style:name="CcapCouv.B" style:family="table-column"><style:table-column-properties style:column-width="13cm"/></style:style>
    <style:style style:name="CcapCouvCellBleue" style:family="table-cell"><style:table-cell-properties fo:background-color="${bleu}" fo:border="none" fo:padding="0.25cm"/></style:style>
    <style:style style:name="CcapCouvCell" style:family="table-cell"><style:table-cell-properties fo:border="none" fo:padding="0.25cm"/></style:style>
    <style:style style:name="CcapTblBandeau" style:family="table"><style:table-properties style:width="18cm" table:align="margins" fo:margin-top="0.8cm" fo:margin-bottom="0.6cm"/></style:style>
    <style:style style:name="CcapBandeau.A" style:family="table-column"><style:table-column-properties style:column-width="18cm"/></style:style>
    <style:style style:name="CcapBandeauCell" style:family="table-cell"><style:table-cell-properties fo:background-color="${bleu}" fo:border="none" fo:padding="0.7cm"/></style:style>
    <style:style style:name="CcapBandeauTxt" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="CcapEnteteOrg" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="end" fo:margin-bottom="0.4cm"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="${c.couleurs.organisme}"/></style:style>
    <style:style style:name="CcapEnteteLigne" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="end" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="8pt"/></style:style>
    <style:style style:name="CcapTitreProjet" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="center" fo:margin-top="2.2cm" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="18pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="CcapCouvLabel" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="end" fo:margin-bottom="0.1cm"/><style:text-properties fo:font-size="9pt" fo:color="#ffffff"/></style:style>
    <style:style style:name="CcapCouvNumero" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-bottom="0.1cm"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="${bleu}"/></style:style>
    <style:style style:name="CcapCouvProcedure" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:text-align="justify" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9pt" fo:color="${c.couleurs.procedure}"/></style:style>
    <style:style style:name="CcapAnnexesIntro" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-top="1cm" fo:margin-bottom="0.3cm"/></style:style>
    <style:style style:name="CcapLogo" style:family="graphic"><style:graphic-properties style:wrap="run-through" style:vertical-pos="from-top" style:vertical-rel="paragraph" style:horizontal-pos="from-left" style:horizontal-rel="paragraph"/></style:style>
    <style:style style:name="CcapSautSommaire" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:break-before="page" fo:margin-bottom="0cm"/></style:style>
    <style:style style:name="CcapSect" style:family="section"><style:section-properties style:editable="false"/></style:style>
    <text:list-style style:name="CcapPuces">
      <text:list-level-style-bullet text:level="1" text:bullet-char="•"><style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="1.27cm" fo:text-indent="-0.635cm" fo:margin-left="1.27cm"/></style:list-level-properties></text:list-level-style-bullet>
    </text:list-style>
    <text:list-style style:name="CcapNumeros">
      <text:list-level-style-number text:level="1" style:num-suffix="." style:num-format="1"><style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="1.27cm" fo:text-indent="-0.635cm" fo:margin-left="1.27cm"/></style:list-level-properties></text:list-level-style-number>
    </text:list-style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      <!-- PAGE 1 : COUVERTURE -->
      <text:p text:style-name="CcapEnteteOrg">${logo ? `<draw:frame draw:style-name="CcapLogo" draw:name="Logo" text:anchor-type="paragraph" svg:x="0cm" svg:y="0cm" svg:width="${logoW.toFixed(2)}cm" svg:height="${logoH}cm" draw:z-index="0"><draw:image xlink:href="${logoHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>` : ""}${esc(c.entete.organisme)}</text:p>
      ${c.entete.lignes.map((l) => p("CcapEnteteLigne", esc(l))).join("")}
      ${p("CcapTitreProjet", esc(ccap.titreProjet))}
      <table:table table:name="CcapBandeau" table:style-name="CcapTblBandeau">
        <table:table-column table:style-name="CcapBandeau.A"/>
        <table:table-row>${cellule("CcapBandeauCell", c.titreCouverture.map((l) => p("CcapBandeauTxt", esc(l))).join(""))}</table:table-row>
      </table:table>
      <table:table table:name="CcapCouverture" table:style-name="CcapTblCouv">
        <table:table-column table:style-name="CcapCouv.A"/><table:table-column table:style-name="CcapCouv.B"/>
        <table:table-row>
          ${cellule("CcapCouvCellBleue", p("CcapCouvLabel", "Marché n°") + p("CcapCouvLabel", "Procédure de passation"))}
          ${cellule("CcapCouvCell", p("CcapCouvNumero", esc(ccap.numeroMarche)) + p("CcapCouvProcedure", esc(ccap.procedurePassation)))}
        </table:table-row>
      </table:table>
      ${p("CcapAnnexesIntro", esc(`Le présent CCAP comporte les ${ccap.annexes.length} annexe${ccap.annexes.length > 1 ? "s" : ""} suivante${ccap.annexes.length > 1 ? "s" : ""} :`))}
      ${annexesXml}

      <!-- PAGE 2 : SOMMAIRE -->
      <text:p text:style-name="CcapSautSommaire"/>
      ${sommaireXml}

      <!-- ARTICLES -->
      ${articlesXml}
    </office:text>
  </office:body>
</office:document-content>`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${mimetype}"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${
    logo ? `\n  <manifest:file-entry manifest:full-path="${logoHref}" manifest:media-type="${logo.mime}"/>` : ""
  }
</manifest:manifest>`;

  const enc = new TextEncoder();
  const entries: EntreeZip[] = [
    { name: "mimetype", data: enc.encode(mimetype), compress: false },
    { name: "META-INF/manifest.xml", data: enc.encode(manifestXml), compress: true },
    { name: "meta.xml", data: enc.encode(metaXml), compress: true },
    { name: "styles.xml", data: enc.encode(stylesXml), compress: true },
    { name: "content.xml", data: enc.encode(contentXml), compress: true },
    ...(logo ? [{ name: logoHref, data: logo.data, compress: false }] : []),
  ];
  return construireZip(entries);
}
