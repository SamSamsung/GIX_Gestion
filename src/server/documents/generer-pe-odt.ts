import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { DocumentModele, DonneesDocumentPE } from "@/lib/documents/types";
import { chargerImageConfig, decoderImageDataUrl, type ImageChargee } from "./assets";
import { construireZip, xmlEscape, type EntreeZip } from "./zip-odf";

function paras(texte: string, style: string, defaut = "—"): string {
  const propre = (texte || defaut).replaceAll("\r\n", "\n");
  return propre
    .split("\n")
    .map((l) => `<text:p text:style-name="${style}">${xmlEscape(l)}</text:p>`)
    .join("");
}

/**
 * Programme d'Évaluation (PE) au format LibreOffice Writer (.odt),
 * calqué sur `PE_Modele_BOULANGIX.odt` et alimenté par `CONFIG_ORGANISATION.pe`.
 */
export function genererPeOdt(doc: DocumentModele, pe: DonneesDocumentPE): Uint8Array {
  const cfg = obtenirConfigCellule(doc.celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const mimetype = "application/vnd.oasis.opendocument.text";

  const images: { href: string; img: ImageChargee }[] = [];
  const ajouterImg = (href: string, img: ImageChargee | null) => {
    if (!img) return "";
    if (!images.some((i) => i.href === href)) images.push({ href, img });
    return href;
  };

  const logoCellule = chargerImageConfig(cfg.images.logoCellulePdf);
  const logoEntite = chargerImageConfig(cfg.images.logoEntitePdf);
  const couvImg = chargerImageConfig(cfg.images.peCouverturePdf);

  const logoCelluleHref = ajouterImg(
    logoCellule ? `Pictures/pe-logo-cellule.${logoCellule.ext}` : "",
    logoCellule,
  );
  const logoEntiteHref = ajouterImg(
    logoEntite ? `Pictures/pe-logo-entite.${logoEntite.ext}` : "",
    logoEntite,
  );
  const couvHref = ajouterImg(
    couvImg ? `Pictures/pe-couverture.${couvImg.ext}` : "",
    couvImg,
  );

  const photosOdt: { href: string; img: ImageChargee; legende: string; principale: boolean }[] = [];
  pe.photos.forEach((p, idx) => {
    const img = decoderImageDataUrl(p.dataUrl);
    if (!img) return;
    const href = `Pictures/pe-photo-${idx + 1}.${img.ext}`;
    ajouterImg(href, img);
    photosOdt.push({ href, img, legende: p.legende || p.nom, principale: p.principale });
  });

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${images
    .map((i) => `\n  <manifest:file-entry manifest:full-path="${i.href}" manifest:media-type="${i.img.mime}"/>`)
    .join("")}
</manifest:manifest>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(cPe.titre)} — ${xmlEscape(pe.nomProjet || doc.titre)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>${xmlEscape(cfg.identite.nomApplication)} PE ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2">
  <office:font-face-decls>
    <style:font-face style:name="Liberation Sans" svg:font-family="&apos;Liberation Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
  </office:font-face-decls>
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.12cm" fo:line-height="115%"/>
      <style:text-properties style:font-name="Liberation Sans" fo:font-size="10pt" fo:color="#0f172a"/>
    </style:default-style>
    <style:style style:name="PeHeaderTxt" style:family="paragraph">
      <style:paragraph-properties fo:text-align="end" fo:margin-bottom="0.1cm"/>
      <style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="${cPe.couleurs.bandeau}"/>
    </style:style>
    <style:style style:name="PeFooterMention" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#c9211e"/>
    </style:style>
    <style:style style:name="PeFooterPage" style:family="paragraph">
      <style:paragraph-properties fo:text-align="end" fo:margin-top="0cm" fo:margin-bottom="0cm"/>
      <style:text-properties fo:font-size="8.5pt" fo:color="#334155"/>
    </style:style>
    <style:style style:name="PeH1" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.45cm" fo:margin-bottom="0.14cm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="${cPe.couleurs.bandeau}"/>
    </style:style>
    <style:style style:name="PeH2" style:family="paragraph">
      <style:paragraph-properties fo:margin-top="0.25cm" fo:margin-bottom="0.08cm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#0f172a"/>
    </style:style>
    <style:style style:name="PeBody" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.12cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#1e293b"/>
    </style:style>
    <style:style style:name="PeBullet" style:family="paragraph">
      <style:paragraph-properties fo:margin-left="0.5cm" fo:margin-bottom="0.08cm"/>
      <style:text-properties fo:font-size="10pt" fo:color="#1e293b"/>
    </style:style>
    <style:style style:name="PeBold" style:family="text">
      <style:text-properties fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="PeItalic" style:family="text">
      <style:text-properties fo:font-style="italic"/>
    </style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pmCover">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1.4cm" fo:margin-bottom="1.4cm" fo:margin-left="1.8cm" fo:margin-right="1.8cm"/>
    </style:page-layout>
    <style:page-layout style:name="pmStd">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1.4cm" fo:margin-bottom="1.4cm" fo:margin-left="1.8cm" fo:margin-right="1.8cm"/>
      <style:header-style><style:header-footer-properties fo:min-height="0.6cm" fo:margin-bottom="0.25cm"/></style:header-style>
      <style:footer-style><style:header-footer-properties fo:min-height="0.6cm" fo:margin-top="0.25cm"/></style:footer-style>
    </style:page-layout>
    <style:style style:name="PeFtrTbl" style:family="table">
      <style:table-properties style:width="17.4cm" table:align="center" table:border-model="collapsing"/>
    </style:style>
    <style:style style:name="PeFtrColSide" style:family="table-column"><style:table-column-properties style:column-width="3.2cm"/></style:style>
    <style:style style:name="PeFtrColMid" style:family="table-column"><style:table-column-properties style:column-width="11cm"/></style:style>
    <style:style style:name="PeFtrCell" style:family="table-cell"><style:table-cell-properties fo:border="none" fo:padding="0cm" style:vertical-align="middle"/></style:style>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="First_20_Page" style:page-layout-name="pmCover" style:next-style-name="Standard"/>
    <style:master-page style:name="Standard" style:page-layout-name="pmStd">
      <style:header>
        <text:p text:style-name="PeHeaderTxt">${xmlEscape(cfg.identite.entetePe)}</text:p>
      </style:header>
      <style:footer>
        <table:table table:name="FooterPE" table:style-name="PeFtrTbl">
          <table:table-column table:style-name="PeFtrColSide"/>
          <table:table-column table:style-name="PeFtrColMid"/>
          <table:table-column table:style-name="PeFtrColSide"/>
          <table:table-row>
            <table:table-cell table:style-name="PeFtrCell"><text:p text:style-name="PeFooterPage"/></table:table-cell>
            <table:table-cell table:style-name="PeFtrCell"><text:p text:style-name="PeFooterMention">${xmlEscape(cfg.identite.mentionDiffusion)}</text:p></table:table-cell>
            <table:table-cell table:style-name="PeFtrCell"><text:p text:style-name="PeFooterPage"><text:page-number>1</text:page-number> / <text:page-count>1</text:page-count></text:p></table:table-cell>
          </table:table-row>
        </table:table>
      </style:footer>
    </style:master-page>
  </office:master-styles>
</office:document-styles>`;

  const evolRows = [...pe.evolutions];
  while (evolRows.length < 3) evolRows.push({ edition: "", date: "", nature: "" });
  const evolXml = evolRows
    .map(
      (e) =>
        `<table:table-row><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(e.edition)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(e.date)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(e.nature)}</text:p></table:table-cell></table:table-row>`,
    )
    .join("");

  const photosXml =
    photosOdt.length > 0
      ? `<text:p text:style-name="PeCenter">${photosOdt
          .map((ph, i) => {
            const ratio = ph.img.width / Math.max(1, ph.img.height);
            let wCm = photosOdt.length === 1 ? 8.0 : 5.2;
            let hCm = wCm / ratio;
            if (hCm > 5.0) {
              hCm = 5.0;
              wCm = hCm * ratio;
            }
            return `<draw:frame draw:style-name="PeImg" draw:name="PhotoProd_${i}" text:anchor-type="as-char" svg:width="${wCm.toFixed(2)}cm" svg:height="${hCm.toFixed(2)}cm"><draw:image xlink:href="${ph.href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;
          })
          .join(`<text:s text:c="2"/>`)}</text:p>${photosOdt
          .filter((ph) => ph.legende)
          .map(
            (ph, i) =>
              `<text:p text:style-name="PeCaption">${xmlEscape(`Photo ${i + 1}${ph.principale ? " (principale — FDP)" : ""} : ${ph.legende}`)}</text:p>`,
          )
          .join("")}`
      : "";

  const metaProduitRows: [string, string][] = [
    ["Fabricant", pe.fabricant || "—"],
    ["Références", pe.referencesProduit || "—"],
    ["Version testée", pe.versionTestee || "—"],
    ["Date des essais", pe.dateEssais || "jj / mm / aaaa"],
    ["Testeurs", pe.testeurs || "—"],
    ["Numéro de rapport", pe.numeroDocument || "—"],
  ];
  const metaProduit = metaProduitRows
    .map(
      ([k, val]) =>
        `<table:table-row><table:table-cell table:style-name="PeCellMetaLbl" office:value-type="string"><text:p text:style-name="PeCellHdr">${xmlEscape(k)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(val)}</text:p></table:table-cell></table:table-row>`,
    )
    .join("");

  const abrevRows = [...pe.abreviations];
  while (abrevRows.length < 3) abrevRows.push({ sigle: "", signification: "" });
  const abrevXml = abrevRows
    .map(
      (a) =>
        `<table:table-row><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellHdr">${xmlEscape(a.sigle)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(a.signification)}</text:p></table:table-cell></table:table-row>`,
    )
    .join("");

  const configXml =
    pe.configurations.length > 0
      ? `<text:p text:style-name="PeH2">Configurations retenues</text:p>
      <table:table table:name="TblConfigs" table:style-name="PeTbl17">
        <table:table-column table:style-name="PeColC1"/><table:table-column table:style-name="PeColC2"/><table:table-column table:style-name="PeColC3"/>
        <table:table-row>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">N° de configuration</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Produit</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Nom</text:p></table:table-cell>
        </table:table-row>
        ${pe.configurations
          .map(
            (cf) =>
              `<table:table-row><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(cf.numero)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(cf.produit)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(cf.nom)}</text:p></table:table-cell></table:table-row>`,
          )
          .join("")}
      </table:table>
      <text:p text:style-name="PeSpacer"/>`
      : "";

  const progRowsXml = pe.criteresParCategorie
    .map((g) => {
      const lignes =
        g.criteres.length > 0
          ? g.criteres
          : [{ intitule: "Aucun critère défini", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" }];
      return lignes
        .map((cr, idx) => {
          const catCell =
            idx === 0
              ? `<table:table-cell table:style-name="PeCellItem" table:number-rows-spanned="${lignes.length}" office:value-type="string"><text:p text:style-name="PeCellHdr">${xmlEscape(g.libelle)}</text:p></table:table-cell>`
              : `<table:covered-table-cell/>`;
          return `<table:table-row>${catCell}<table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellHdr">${xmlEscape(cr.intitule)}</text:p>${cr.methodologie ? `<text:p text:style-name="PeCellSmall">${xmlEscape(cr.methodologie)}</text:p>` : ""}</table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(cr.configuration)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(cr.mesures)}</text:p></table:table-cell><table:table-cell table:style-name="PeCell" office:value-type="string"><text:p text:style-name="PeCellTxt">${xmlEscape(cr.materielNecessaire)}</text:p></table:table-cell></table:table-row>`;
        })
        .join("");
    })
    .join("");

  const categoriesDefsXml = pe.criteresParCategorie
    .map(
      (g) =>
        `<text:p text:style-name="PeH2">${xmlEscape(g.titrePe)} :</text:p><text:p text:style-name="PeBody">${xmlEscape(g.description)}</text:p>`,
    )
    .join("");

  const logoCovXml = logoCelluleHref
    ? `<draw:frame draw:style-name="PeImg" draw:name="LogoPE" text:anchor-type="as-char" svg:width="3.6cm" svg:height="3.6cm"><draw:image xlink:href="${logoCelluleHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`
    : "";
  const miniLogoXml = logoEntiteHref
    ? `<draw:frame draw:style-name="PeImg" draw:name="MiniLogo" text:anchor-type="as-char" svg:width="0.9cm" svg:height="0.9cm"><draw:image xlink:href="${logoEntiteHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame> `
    : "";
  const couvImgXml = couvHref
    ? `<text:p text:style-name="PeCenter"><draw:frame draw:style-name="PeImg" draw:name="ImgCouv" text:anchor-type="as-char" svg:width="11.5cm" svg:height="10.6cm"><draw:image xlink:href="${couvHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>`
    : "";

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="PeTbl17" style:family="table"><style:table-properties style:width="17.4cm" table:align="center" table:border-model="collapsing"/></style:style>
    <style:style style:name="PeCol6" style:family="table-column"><style:table-column-properties style:column-width="5.8cm"/></style:style>
    <style:style style:name="PeCol58" style:family="table-column"><style:table-column-properties style:column-width="5.8cm"/></style:style>
    <style:style style:name="PeCol116" style:family="table-column"><style:table-column-properties style:column-width="11.6cm"/></style:style>
    <style:style style:name="PeColEv1" style:family="table-column"><style:table-column-properties style:column-width="2.4cm"/></style:style>
    <style:style style:name="PeColEv2" style:family="table-column"><style:table-column-properties style:column-width="3.6cm"/></style:style>
    <style:style style:name="PeColEv3" style:family="table-column"><style:table-column-properties style:column-width="11.4cm"/></style:style>
    <style:style style:name="PeColMeta1" style:family="table-column"><style:table-column-properties style:column-width="4.8cm"/></style:style>
    <style:style style:name="PeColMeta2" style:family="table-column"><style:table-column-properties style:column-width="12.6cm"/></style:style>
    <style:style style:name="PeColAbr1" style:family="table-column"><style:table-column-properties style:column-width="4.2cm"/></style:style>
    <style:style style:name="PeColAbr2" style:family="table-column"><style:table-column-properties style:column-width="13.2cm"/></style:style>
    <style:style style:name="PeColC1" style:family="table-column"><style:table-column-properties style:column-width="4.2cm"/></style:style>
    <style:style style:name="PeColC2" style:family="table-column"><style:table-column-properties style:column-width="6.2cm"/></style:style>
    <style:style style:name="PeColC3" style:family="table-column"><style:table-column-properties style:column-width="7.0cm"/></style:style>
    <style:style style:name="PeColP1" style:family="table-column"><style:table-column-properties style:column-width="2.6cm"/></style:style>
    <style:style style:name="PeColP2" style:family="table-column"><style:table-column-properties style:column-width="5.4cm"/></style:style>
    <style:style style:name="PeColP3" style:family="table-column"><style:table-column-properties style:column-width="3.2cm"/></style:style>
    <style:style style:name="PeColP4" style:family="table-column"><style:table-column-properties style:column-width="3.2cm"/></style:style>
    <style:style style:name="PeColP5" style:family="table-column"><style:table-column-properties style:column-width="3.0cm"/></style:style>
    <style:style style:name="PeCellNone" style:family="table-cell"><style:table-cell-properties fo:border="none" fo:padding="0.14cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeCellBanner" style:family="table-cell"><style:table-cell-properties fo:background-color="${cPe.couleurs.bandeau}" fo:border="none" fo:padding="0.35cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeCell" style:family="table-cell"><style:table-cell-properties fo:border="0.7pt solid #334155" fo:padding="0.14cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeCellMetaLbl" style:family="table-cell"><style:table-cell-properties fo:background-color="${cPe.couleurs.fondTableau}" fo:border="0.7pt solid #334155" fo:padding="0.14cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeCellItem" style:family="table-cell"><style:table-cell-properties fo:background-color="${cPe.couleurs.fondTableau}" fo:border="0.7pt solid #334155" fo:padding="0.14cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeCellHdrBg" style:family="table-cell"><style:table-cell-properties fo:background-color="${cPe.couleurs.bandeau}" fo:border="0.7pt solid #334155" fo:padding="0.14cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeImg" style:family="graphic"><style:graphic-properties fo:margin="0cm"/></style:style>
    <style:style style:name="PeCoverEntite" style:family="paragraph"><style:paragraph-properties fo:text-align="end"/><style:text-properties fo:font-size="11pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeCoverMain" style:family="paragraph"><style:paragraph-properties fo:text-align="end" fo:margin-top="0.15cm" fo:margin-bottom="0.15cm"/><style:text-properties fo:font-size="19pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeCoverMeta" style:family="paragraph"><style:paragraph-properties fo:text-align="end" fo:margin-bottom="0.06cm"/><style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#1e293b"/></style:style>
    <style:style style:name="PeCoverSlogan" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9.5pt" fo:font-style="italic" fo:color="#334155"/></style:style>
    <style:style style:name="PeCoverTitreEval" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.25cm" fo:margin-bottom="0.25cm"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeProdBanner" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:background-color="${cPe.couleurs.bandeau}" fo:padding="0.25cm" fo:margin-top="0.3cm" fo:margin-bottom="0.25cm"/><style:text-properties fo:font-size="13pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="PeCenter" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-top="0.15cm" fo:margin-bottom="0.15cm"/></style:style>
    <style:style style:name="PeCaption" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.1cm"/><style:text-properties fo:font-size="8.5pt" fo:font-style="italic" fo:color="#475569"/></style:style>
    <style:style style:name="PeCellHdr" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.04cm"/><style:text-properties fo:font-size="9.5pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeCellHdrWhite" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.04cm"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="PeCellTxt" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.04cm"/><style:text-properties fo:font-size="9pt" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeCellSmall" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.02cm"/><style:text-properties fo:font-size="8.5pt" fo:color="#475569"/></style:style>
    <style:style style:name="PeSpacer" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.2cm"/></style:style>
    <style:style style:name="PeBreak" style:family="paragraph" style:master-page-name="Standard"><style:paragraph-properties fo:break-before="page" fo:margin-bottom="0.18cm"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="${cPe.couleurs.bandeau}"/></style:style>
    <style:style style:name="PeH1Break" style:family="paragraph" style:parent-style-name="PeH1"><style:paragraph-properties fo:break-before="page"/></style:style>
    <style:style style:name="PeTocEntry" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.12cm"/><style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>
      <table:table table:name="CoverPE" table:style-name="PeTbl17">
        <table:table-column table:style-name="PeCol58"/><table:table-column table:style-name="PeCol116"/>
        <table:table-row>
          <table:table-cell table:style-name="PeCellNone" office:value-type="string"><text:p text:style-name="PeCenter">${logoCovXml}</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellNone" office:value-type="string">
            <text:p text:style-name="PeCoverEntite">${xmlEscape(cfg.identite.entite)}</text:p>
            <text:p text:style-name="PeCoverMain">${xmlEscape(cPe.titre)}</text:p>
            <text:p text:style-name="PeCoverMeta">Auteur : ${xmlEscape(pe.auteur || "—")}</text:p>
            <text:p text:style-name="PeCoverMeta">${xmlEscape(cfg.identite.documentCellule)}</text:p>
            <text:p text:style-name="PeCoverMeta">N° ${xmlEscape(pe.numeroDocument)}</text:p>
            <text:p text:style-name="PeCoverMeta">${xmlEscape(cfg.identite.sigleCellule)}</text:p>
          </table:table-cell>
        </table:table-row>
      </table:table>
      <text:p text:style-name="PeCoverSlogan">${miniLogoXml}${xmlEscape(cfg.identite.slogan)}</text:p>
      <text:p text:style-name="PeCoverTitreEval">${xmlEscape(pe.titreEvaluation || pe.nomProjet)}</text:p>
      <table:table table:name="CoverBanner" table:style-name="PeTbl17">
        <table:table-column table:style-name="PeCol116"/><table:table-column table:style-name="PeCol58"/>
        <table:table-row>
          <table:table-cell table:style-name="PeCellBanner" table:number-columns-spanned="2" office:value-type="string">${couvImgXml}</table:table-cell>
          <table:covered-table-cell/>
        </table:table-row>
      </table:table>

      <text:p text:style-name="PeBreak">ÉVOLUTION DU DOCUMENT</text:p>
      <table:table table:name="TblEvol" table:style-name="PeTbl17">
        <table:table-column table:style-name="PeColEv1"/><table:table-column table:style-name="PeColEv2"/><table:table-column table:style-name="PeColEv3"/>
        <table:table-row>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Édition</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Date</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Nature de la modification</text:p></table:table-cell>
        </table:table-row>
        ${evolXml}
      </table:table>
      <text:p text:style-name="PeProdBanner">${xmlEscape(pe.nomProduit || pe.nomProjet)}</text:p>
      ${photosXml}
      <table:table table:name="TblMetaProd" table:style-name="PeTbl17">
        <table:table-column table:style-name="PeColMeta1"/><table:table-column table:style-name="PeColMeta2"/>
        ${metaProduit}
      </table:table>

      <text:p text:style-name="PeH1Break">Table des matières</text:p>
      <text:p text:style-name="PeTocEntry">1 - Destinataires</text:p>
      <text:p text:style-name="PeTocEntry">2 - Références</text:p>
      <text:p text:style-name="PeTocEntry">3 - Abréviations</text:p>
      <text:p text:style-name="PeTocEntry">4 - Contexte général</text:p>
      <text:p text:style-name="PeTocEntry">5 - Description du matériel</text:p>
      <text:p text:style-name="PeTocEntry">6 - Programme détaillé des essais</text:p>
      <text:p text:style-name="PeTocEntry">7 - Objectifs calendaires</text:p>
      <text:p text:style-name="PeTocEntry">8 - Contraintes chronologiques des essais</text:p>
      <text:p text:style-name="PeTocEntry">9 - Convention de preuve entre les 2 parties</text:p>
      <text:p text:style-name="PeTocEntry">10 - Annexes</text:p>

      <text:h text:style-name="PeH1Break" text:outline-level="1">1 - Destinataires</text:h>
      <text:p text:style-name="PeH2">Diffusion externe :</text:p>
      ${pe.destinatairesExternes.length > 0 ? pe.destinatairesExternes.map((d) => `<text:p text:style-name="PeBullet">• ${xmlEscape(d)}</text:p>`).join("") : `<text:p text:style-name="PeBullet">—</text:p>`}
      <text:p text:style-name="PeH2">Diffusion interne :</text:p>
      ${pe.destinatairesInternes.length > 0 ? pe.destinatairesInternes.map((d) => `<text:p text:style-name="PeBullet">• ${xmlEscape(d)}</text:p>`).join("") : `<text:p text:style-name="PeBullet">—</text:p>`}

      <text:h text:style-name="PeH1" text:outline-level="1">2 - Références</text:h>
      ${pe.referencesDoc.length > 0 ? pe.referencesDoc.map((r, i) => `<text:p text:style-name="PeBody">[${i + 1}] ${xmlEscape(r)}</text:p>`).join("") : `<text:p text:style-name="PeBody">—</text:p>`}

      <text:h text:style-name="PeH1" text:outline-level="1">3 - Abréviations</text:h>
      <table:table table:name="TblAbrev" table:style-name="PeTbl17">
        <table:table-column table:style-name="PeColAbr1"/><table:table-column table:style-name="PeColAbr2"/>
        <table:table-row>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Sigle</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Signification</text:p></table:table-cell>
        </table:table-row>
        ${abrevXml}
      </table:table>

      <text:h text:style-name="PeH1" text:outline-level="1">4 - Contexte général</text:h>
      ${paras(pe.contexteGeneral, "PeBody")}

      <text:h text:style-name="PeH1" text:outline-level="1">5 - Description du matériel</text:h>
      ${paras(pe.descriptionMateriel, "PeBody")}

      <text:h text:style-name="PeH1" text:outline-level="1">6 - Programme détaillé des essais</text:h>
      ${pe.objectifGeneral ? `<text:p text:style-name="PeBody"><text:span text:style-name="PeBold">Objectif : </text:span>${xmlEscape(pe.objectifGeneral)}</text:p>` : ""}
      ${configXml}
      <table:table table:name="TblProg" table:style-name="PeTbl17">
        <table:table-column table:style-name="PeColP1"/><table:table-column table:style-name="PeColP2"/><table:table-column table:style-name="PeColP3"/><table:table-column table:style-name="PeColP4"/><table:table-column table:style-name="PeColP5"/>
        <table:table-row>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Item</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Critères / Essais</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Configuration</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Mesures / relevés</text:p></table:table-cell>
          <table:table-cell table:style-name="PeCellHdrBg" office:value-type="string"><text:p text:style-name="PeCellHdrWhite">Matériel nécessaire</text:p></table:table-cell>
        </table:table-row>
        ${progRowsXml}
      </table:table>
      ${categoriesDefsXml}

      <text:h text:style-name="PeH1" text:outline-level="1">7 - Objectifs calendaires</text:h>
      ${paras(pe.objectifsCalendaires, "PeBody")}

      <text:h text:style-name="PeH1" text:outline-level="1">8 - Contraintes chronologiques des essais</text:h>
      ${paras(pe.contraintesChronologiques, "PeBody")}

      <text:h text:style-name="PeH1" text:outline-level="1">9 - Convention de preuve entre les 2 parties</text:h>
      ${paras(pe.conventionPreuve, "PeBody")}

      <text:h text:style-name="PeH1" text:outline-level="1">10 - Annexes</text:h>
      ${paras(pe.annexesTexte, "PeBody")}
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
  for (const i of images) {
    entries.push({ name: i.href, data: i.img.data, compress: false });
  }
  return construireZip(entries);
}
