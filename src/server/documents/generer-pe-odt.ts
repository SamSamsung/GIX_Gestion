import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { DocumentModele, DonneesDocumentPE } from "@/lib/documents/types";
import { chargerImageConfig, decoderImageDataUrl, type ImageChargee } from "./assets";
import { construireZip, xmlEscape, type EntreeZip } from "./zip-odf";

export function paras(texte: string, style = "PeBody", vide = "—"): string {
  const brut = (texte || "").trim() || vide;
  return brut
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((l) => `<text:p text:style-name="${style}">${xmlEscape(l)}</text:p>`)
    .join("");
}

/** Paramètres du socle ODT commun au Programme et au Rapport d'Évaluation. */
export interface ParamsOdtEvaluation {
  titreDocument: string;
  titreMeta: string;
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  evolutions: { edition: string; date: string; nature: string }[];
  nomProduit: string;
  photos: { dataUrl: string; legende: string }[];
  /** Fiche matériel de la page 3 : [libellé, valeur, texte d'aide]. */
  metaRows: [string, string, string][];
  sommaire: { titre: string; page: number; niveau?: 2 }[];
  /** Pages 5 et suivantes (XML ODF déjà échappé). */
  corpsXml: string;
  /** Styles automatiques propres au document. */
  stylesXml?: string;
}

/**
 * Socle ODT commun au PE et au RE : styles, en-tête / pied de page, couverture,
 * évolution du document, page produit et sommaire. Le corps (pages 5+) est fourni par l'appelant.
 */
export function construireOdtEvaluation(doc: DocumentModele, p: ParamsOdtEvaluation): Uint8Array {
  const cfg = obtenirConfigCellule(doc.celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const etiquette = cPe.couvertureEtiquettes;
  const mimetype = "application/vnd.oasis.opendocument.text";

  const colBandeau = cPe.couleurs.bandeau; // #355269
  const colAccent = cPe.couleurs.accent; // #5983b0
  const colProgramme = cPe.couleurs.tableauProgramme; // #355269
  const colFondTableau = cPe.couleurs.fondTableau; // #eef3f8
  const colBordure = cPe.couleurs.bordure; // #94a3b8
  const colEnteteGris = cPe.couleurs.enteteGris; // #999999
  const colMentionRouge = cPe.couleurs.mentionRouge; // #f10d0c

  const images: { href: string; img: ImageChargee }[] = [];
  const pushImg = (href: string, img: ImageChargee | null): string => {
    if (!img) return "";
    if (!images.some((i) => i.href === href)) images.push({ href, img });
    return href;
  };

  // Privilégier les logos PNG transparents en ODT pour la superposition sur la couverture
  const logoCellule =
    chargerImageConfig(cfg.images.logoCelluleWeb) ?? chargerImageConfig(cfg.images.logoCellulePdf);
  const logoEntite =
    chargerImageConfig(cfg.images.logoEntiteWeb) ?? chargerImageConfig(cfg.images.logoEntitePdf);
  const couvImg = chargerImageConfig(cfg.images.peCouverturePdf);

  const logoCelluleHref = logoCellule ? pushImg(`Pictures/pe-logo-cellule.${logoCellule.ext}`, logoCellule) : "";
  const logoEntiteHref = logoEntite ? pushImg(`Pictures/pe-logo-entite.${logoEntite.ext}`, logoEntite) : "";
  const couvHref = couvImg ? pushImg(`Pictures/pe-couverture.${couvImg.ext}`, couvImg) : "";

  const photosProd: { href: string; wCm: number; hCm: number; legende: string; mime: string }[] = [];
  const maxW = p.photos.length === 1 ? 9.5 : 7.8;
  const maxH = p.photos.length === 1 ? 8.0 : 7.2;
  p.photos.forEach((ph, i) => {
    const img = decoderImageDataUrl(ph.dataUrl);
    if (!img) return;
    const href = pushImg(`Pictures/pe-photo-${i + 1}.${img.ext}`, img);
    const ratio = img.width / Math.max(1, img.height);
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    photosProd.push({ href, wCm: w, hCm: h, legende: ph.legende.trim(), mime: img.mime });
  });

  // Table 9 : Évolution du document (minimum 6 lignes, style blanc épuré)
  const evolRows = [...p.evolutions];
  while (evolRows.length < 6) evolRows.push({ edition: "", date: "", nature: "" });
  const evolXml = evolRows
    .map(
      (e) =>
        `<table:table-row><table:table-cell table:style-name="PeT9D1" office:value-type="string"><text:p text:style-name="PeT9TxtC">${xmlEscape(e.edition)}</text:p></table:table-cell><table:table-cell table:style-name="PeT9D1" office:value-type="string"><text:p text:style-name="PeT9TxtC">${xmlEscape(e.date)}</text:p></table:table-cell><table:table-cell table:style-name="PeT9D2" office:value-type="string"><text:p text:style-name="PeT9TxtL">${xmlEscape(e.nature)}</text:p></table:table-cell></table:table-row>`,
    )
    .join("");

  // Photos produit (côte à côte si >= 2, centrée si 1) — tableau sans bordure dédié
  let photosXml = "";
  if (photosProd.length === 1) {
    const ph = photosProd[0]!;
    photosXml = `<text:p text:style-name="PeCentre"><draw:frame draw:style-name="PeImgInline" draw:name="ImageProd1" text:anchor-type="as-char" svg:width="${ph.wCm.toFixed(2)}cm" svg:height="${ph.hCm.toFixed(2)}cm"><draw:image xlink:href="${ph.href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${ph.mime}"/></draw:frame></text:p>${ph.legende ? `<text:p text:style-name="PeCaption">${xmlEscape(ph.legende)}</text:p>` : ""}`;
  } else if (photosProd.length >= 2) {
    const paires: string[] = [];
    for (let i = 0; i < photosProd.length; i += 2) {
      const a = photosProd[i]!;
      const b = photosProd[i + 1];
      const cellPhoto = (ph: typeof a | undefined, idx: number) =>
        ph
          ? `<table:table-cell table:style-name="PeCellNone" office:value-type="string"><text:p text:style-name="PeCentre"><draw:frame draw:style-name="PeImgInline" draw:name="ImageProd${idx}" text:anchor-type="as-char" svg:width="${ph.wCm.toFixed(2)}cm" svg:height="${ph.hCm.toFixed(2)}cm"><draw:image xlink:href="${ph.href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${ph.mime}"/></draw:frame></text:p>${ph.legende ? `<text:p text:style-name="PeCaption">${xmlEscape(ph.legende)}</text:p>` : ""}</table:table-cell>`
          : `<table:table-cell table:style-name="PeCellNone" office:value-type="string"><text:p text:style-name="PeCentre"/></table:table-cell>`;
      paires.push(`<table:table-row>${cellPhoto(a, i + 1)}${cellPhoto(b, i + 2)}</table:table-row>`);
    }
    photosXml = `<table:table table:name="PePhotos" table:style-name="PeTblPhotos"><table:table-column table:style-name="PePhotoCol"/><table:table-column table:style-name="PePhotoCol"/>${paires.join("")}</table:table>`;
  }

  // Table 7 : Métadonnées produit (fond 100 % blanc, encadrement 0.5pt noir)
  const metaRows = p.metaRows;
  const tableau7Xml = metaRows
    .map(([label, val, ph], idx) => {
      const rempli = val.trim().length > 0;
      const cellStyleL = idx === 0 ? "Tableau7.A1" : "Tableau7.A2";
      const cellStyleR = idx === 0 ? "Tableau7.B1" : "Tableau7.B2";
      const txtStyleR = rempli ? "PeT7Val" : "PeT7Placeholder";
      return `<table:table-row><table:table-cell table:style-name="${cellStyleL}" office:value-type="string"><text:p text:style-name="PeT7Lbl">${xmlEscape(label)}</text:p></table:table-cell><table:table-cell table:style-name="${cellStyleR}" office:value-type="string"><text:p text:style-name="${txtStyleR}">${xmlEscape(rempli ? val : ph)}</text:p></table:table-cell></table:table-row>`;
    })
    .join("");

  // Sommaire (Page 4)
  const sommaireXml = p.sommaire
    .map(
      (e) =>
        `<text:p text:style-name="${e.niveau === 2 ? "PeSommaireLigne2" : "PeSommaireLigne"}">${xmlEscape(e.titre)}<text:tab/>${e.page}</text:p>`,
    )
    .join("");

  // Couverture : éléments graphiques superposés dans Tableau8.A8 (#5983b0)
  const coverLogoXml = logoCelluleHref
    ? `<draw:frame draw:style-name="PeImgInline" draw:name="LogoCoverTop" text:anchor-type="as-char" svg:width="4.40cm" svg:height="4.40cm"><draw:image xlink:href="${logoCelluleHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${logoCellule!.mime}"/></draw:frame>`
    : "";
  const miniLogoXml = logoEntiteHref
    ? `<draw:frame draw:style-name="PeImgInline" draw:name="LogoEntiteCover" text:anchor-type="as-char" svg:width="0.95cm" svg:height="0.95cm"><draw:image xlink:href="${logoEntiteHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${logoEntite!.mime}"/></draw:frame>`
    : "";

  const formeRectXml = `<draw:rect text:anchor-type="paragraph" draw:z-index="0" draw:name="Forme 3" draw:style-name="PeShapeBandeau" svg:x="-0.10cm" svg:y="8.65cm" svg:width="9.08cm" svg:height="4.85cm"/>`;
  const formeTriangleXml = `<draw:custom-shape text:anchor-type="paragraph" draw:z-index="1" draw:name="Forme 2" draw:style-name="PeShapeBandeau" svg:x="8.90cm" svg:y="-0.10cm" svg:width="8.10cm" svg:height="5.90cm"><text:p/><draw:enhanced-geometry svg:viewBox="0 0 21600 21600" draw:mirror-horizontal="true" draw:mirror-vertical="true" draw:glue-points="0 0 0 10800 0 21600 10800 21600 21600 21600 10800 10800" draw:type="right-triangle" draw:enhanced-path="M 0 0 L 21600 21600 0 21600 0 0 Z N"/></draw:custom-shape>`;
  const coverCollageXml = couvHref
    ? `<draw:frame draw:style-name="PeImgOver" draw:name="Image28" text:anchor-type="paragraph" draw:z-index="2" svg:x="2.63cm" svg:y="1.25cm" svg:width="11.74cm" svg:height="10.73cm"><draw:image xlink:href="${couvHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${couvImg!.mime}"/></draw:frame>`
    : "";
  const coverCenterLogoXml = logoCelluleHref
    ? `<draw:frame draw:style-name="PeImgOver" draw:name="Image29" text:anchor-type="paragraph" draw:z-index="6" svg:x="6.61cm" svg:y="4.73cm" svg:width="3.77cm" svg:height="3.77cm"><draw:image xlink:href="${logoCelluleHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="${logoCellule!.mime}"/></draw:frame>`
    : "";
  const coverLabelsXml = [
    { txt: etiquette[0], x: "3.15cm", y: "2.05cm", z: 7 },
    { txt: etiquette[1], x: "11.15cm", y: "2.15cm", z: 8 },
    { txt: etiquette[2], x: "3.15cm", y: "10.55cm", z: 9 },
    { txt: etiquette[3], x: "10.95cm", y: "10.55cm", z: 10 },
  ]
    .map(
      (lb, i) =>
        `<draw:frame text:anchor-type="paragraph" draw:z-index="${lb.z}" draw:name="CadreCover${i + 1}" draw:style-name="PeCoverLabelBox" draw:text-style-name="PeCoverLabelTxt" svg:width="3.26cm" svg:height="0.55cm" svg:x="${lb.x}" svg:y="${lb.y}"><draw:text-box><text:p><text:span text:style-name="PeCoverLabelSpan">${xmlEscape(lb.txt)}</text:span></text:p></draw:text-box></draw:frame>`,
    )
    .join("");

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(p.titreMeta)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>${xmlEscape(cfg.identite.nomApplication)} ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2">
  <office:font-face-decls>
    <style:font-face style:name="Liberation Sans" svg:font-family="&apos;Liberation Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
    <style:font-face style:name="Noto Sans" svg:font-family="&apos;Noto Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
    <style:font-face style:name="Arial" svg:font-family="Arial" style:font-family-generic="swiss" style:font-pitch="variable"/>
  </office:font-face-decls>
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.12cm" fo:line-height="115%"/>
      <style:text-properties style:font-name="Noto Sans" fo:font-size="11pt" fo:color="#000000" fo:language="fr" fo:country="FR"/>
    </style:default-style>
    <style:style style:name="Standard" style:family="paragraph" style:class="text"/>
    <style:style style:name="Heading_20_1" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-top="0.35cm" fo:margin-bottom="0.15cm" fo:keep-with-next="always"/>
      <style:text-properties style:font-name="Noto Sans" fo:font-size="15pt" fo:font-weight="bold" fo:color="${colBandeau}"/>
    </style:style>
    <style:style style:name="Heading1Break" style:family="paragraph" style:parent-style-name="Heading_20_1">
      <style:paragraph-properties fo:break-before="page" fo:margin-top="0cm" fo:margin-bottom="0.15cm" fo:keep-with-next="always"/>
    </style:style>
    <style:style style:name="PeHeaderTxt" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/>
      <style:text-properties style:font-name="Noto Sans" fo:font-size="10pt" fo:font-style="italic" fo:color="${colEnteteGris}"/>
    </style:style>
    <style:style style:name="PeFooterMention" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/>
      <style:text-properties style:font-name="Noto Sans" fo:font-size="10pt" fo:font-weight="normal" fo:color="${colMentionRouge}"/>
    </style:style>
    <style:style style:name="PeFooterPage" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:text-align="end" fo:margin-bottom="0cm"/>
      <style:text-properties style:font-name="Noto Sans" fo:font-size="10pt" fo:font-weight="normal" fo:color="#000000"/>
    </style:style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pmCover">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="2cm" fo:margin-bottom="2cm" fo:margin-left="2cm" fo:margin-right="2cm"/>
    </style:page-layout>
    <style:page-layout style:name="pmStd">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="2cm" fo:margin-bottom="2cm" fo:margin-left="2cm" fo:margin-right="2cm"/>
      <style:header-style><style:header-footer-properties fo:min-height="0.7cm" fo:margin-bottom="0.35cm"/></style:header-style>
      <style:footer-style><style:header-footer-properties fo:min-height="0.7cm" fo:margin-top="0.3cm"/></style:footer-style>
    </style:page-layout>
    <style:style style:name="PeFtrTbl" style:family="table"><style:table-properties style:width="17cm" table:align="margins"/></style:style>
    <style:style style:name="PeFtrColSide" style:family="table-column"><style:table-column-properties style:column-width="4.5cm"/></style:style>
    <style:style style:name="PeFtrColMid" style:family="table-column"><style:table-column-properties style:column-width="8cm"/></style:style>
    <style:style style:name="PeFtrCell" style:family="table-cell"><style:table-cell-properties fo:border="none" fo:padding="0cm"/></style:style>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="First_20_Page" style:page-layout-name="pmCover" style:next-style-name="Standard"/>
    <style:master-page style:name="Standard" style:page-layout-name="pmStd">
      <style:header>
        <text:p text:style-name="PeHeaderTxt">${xmlEscape(cfg.identite.entetePe)}</text:p>
      </style:header>
      <style:footer>
        <table:table table:name="PeFtrTbl" table:style-name="PeFtrTbl">
          <table:table-column table:style-name="PeFtrColSide"/><table:table-column table:style-name="PeFtrColMid"/><table:table-column table:style-name="PeFtrColSide"/>
          <table:table-row>
            <table:table-cell table:style-name="PeFtrCell"><text:p text:style-name="PeFooterPage"/></table:table-cell>
            <table:table-cell table:style-name="PeFtrCell"><text:p text:style-name="PeFooterMention">${xmlEscape(cfg.identite.mentionDiffusion)}</text:p></table:table-cell>
            <table:table-cell table:style-name="PeFtrCell"><text:p text:style-name="PeFooterPage"><text:page-number text:select-page="current">2</text:page-number>/<text:page-count>6</text:page-count></text:p></table:table-cell>
          </table:table-row>
        </table:table>
      </style:footer>
    </style:master-page>
  </office:master-styles>
</office:document-styles>`;

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:loext="urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0" office:version="1.2">
  <office:automatic-styles>
    <!-- Styles graphiques -->
    <style:style style:name="PeImgInline" style:family="graphic">
      <style:graphic-properties style:vertical-pos="middle" style:vertical-rel="baseline" draw:stroke="none" draw:fill="none"/>
    </style:style>
    <style:style style:name="PeImgOver" style:family="graphic">
      <style:graphic-properties style:run-through="foreground" style:wrap="run-through" style:vertical-pos="from-top" style:vertical-rel="paragraph" style:horizontal-pos="from-left" style:horizontal-rel="paragraph" draw:wrap-influence-on-position="once-concurrent" loext:allow-overlap="true" draw:stroke="none" draw:fill="none"/>
    </style:style>
    <style:style style:name="PeShapeBandeau" style:family="graphic">
      <style:graphic-properties draw:stroke="none" draw:fill="solid" draw:fill-color="${colBandeau}" style:run-through="foreground" style:wrap="run-through" style:vertical-pos="from-top" style:vertical-rel="paragraph" style:horizontal-pos="from-left" style:horizontal-rel="paragraph" draw:wrap-influence-on-position="once-concurrent" loext:allow-overlap="true"/>
    </style:style>
    <style:style style:name="PeCoverLabelBox" style:family="graphic">
      <style:graphic-properties draw:stroke="none" draw:fill="none" style:run-through="foreground" style:wrap="run-through" style:vertical-pos="from-top" style:vertical-rel="paragraph" style:horizontal-pos="from-left" style:horizontal-rel="paragraph" draw:wrap-influence-on-position="once-concurrent" loext:allow-overlap="true"/>
    </style:style>
    <style:style style:name="PeCoverLabelTxt" style:family="paragraph">
      <style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/>
      <style:text-properties fo:color="#ffffff" style:font-name="Noto Sans" fo:font-size="10pt" fo:font-weight="bold"/>
    </style:style>
    <style:style style:name="PeCoverLabelSpan" style:family="text">
      <style:text-properties fo:color="#ffffff" style:font-name="Noto Sans" fo:font-size="10pt" fo:font-weight="bold"/>
    </style:style>

    <!-- Tableau8 : Couverture (4 rangées encadrées finement #94a3b8) -->
    <style:style style:name="Tableau8" style:family="table"><style:table-properties style:width="17cm" table:align="margins"/></style:style>
    <style:style style:name="Tableau8.Left" style:family="table-column"><style:table-column-properties style:column-width="5.90cm"/></style:style>
    <style:style style:name="Tableau8.Right" style:family="table-column"><style:table-column-properties style:column-width="11.10cm"/></style:style>
    <style:style style:name="Tableau8.8" style:family="table-row"><style:table-row-properties style:min-row-height="13.5cm"/></style:style>
    <style:style style:name="Tableau8.A1" style:family="table-cell"><style:table-cell-properties fo:padding="0.18cm" fo:border="0.5pt solid ${colBordure}" style:vertical-align="middle"/></style:style>
    <style:style style:name="Tableau8.D1" style:family="table-cell"><style:table-cell-properties fo:padding="0.18cm" fo:border="0.5pt solid ${colBordure}" style:vertical-align="middle"/></style:style>
    <style:style style:name="Tableau8.A8" style:family="table-cell"><style:table-cell-properties fo:background-color="${colAccent}" fo:padding="0.097cm" fo:border="0.5pt solid ${colBordure}"/></style:style>

    <!-- Tableau9 : Évolution du document (blanc, traits verticaux internes + sous l'en-tête) -->
    <style:style style:name="Tableau9" style:family="table"><style:table-properties style:width="17cm" table:align="margins"/></style:style>
    <style:style style:name="Tableau9.A" style:family="table-column"><style:table-column-properties style:column-width="2.59cm"/></style:style>
    <style:style style:name="Tableau9.B" style:family="table-column"><style:table-column-properties style:column-width="2.70cm"/></style:style>
    <style:style style:name="Tableau9.C" style:family="table-column"><style:table-column-properties style:column-width="11.71cm"/></style:style>
    <style:style style:name="PeT9H1" style:family="table-cell"><style:table-cell-properties fo:padding="0.12cm" fo:border-left="none" fo:border-top="none" fo:border-right="0.5pt solid #000000" fo:border-bottom="0.5pt solid #000000"/></style:style>
    <style:style style:name="PeT9H2" style:family="table-cell"><style:table-cell-properties fo:padding="0.12cm" fo:border-left="none" fo:border-top="none" fo:border-right="none" fo:border-bottom="0.5pt solid #000000"/></style:style>
    <style:style style:name="PeT9D1" style:family="table-cell"><style:table-cell-properties fo:padding="0.12cm" fo:border-left="none" fo:border-top="none" fo:border-right="0.5pt solid #000000" fo:border-bottom="none"/></style:style>
    <style:style style:name="PeT9D2" style:family="table-cell"><style:table-cell-properties fo:padding="0.12cm" fo:border="none"/></style:style>

    <!-- Tableau7 : Fiche produit -->
    <style:style style:name="Tableau7" style:family="table"><style:table-properties style:width="17cm" table:align="margins"/></style:style>
    <style:style style:name="Tableau7.A" style:family="table-column"><style:table-column-properties style:column-width="4.89cm"/></style:style>
    <style:style style:name="Tableau7.B" style:family="table-column"><style:table-column-properties style:column-width="12.11cm"/></style:style>
    <style:style style:name="Tableau7.A1" style:family="table-cell"><style:table-cell-properties fo:padding="0.14cm" fo:border-left="0.5pt solid #000000" fo:border-right="none" fo:border-top="0.5pt solid #000000" fo:border-bottom="0.5pt solid #000000"/></style:style>
    <style:style style:name="Tableau7.B1" style:family="table-cell"><style:table-cell-properties fo:padding="0.14cm" fo:border="0.5pt solid #000000"/></style:style>
    <style:style style:name="Tableau7.A2" style:family="table-cell"><style:table-cell-properties fo:padding="0.14cm" fo:border-left="0.5pt solid #000000" fo:border-right="none" fo:border-top="none" fo:border-bottom="0.5pt solid #000000"/></style:style>
    <style:style style:name="Tableau7.B2" style:family="table-cell"><style:table-cell-properties fo:padding="0.14cm" fo:border-left="0.5pt solid #000000" fo:border-right="0.5pt solid #000000" fo:border-top="none" fo:border-bottom="0.5pt solid #000000"/></style:style>

    <!-- PeTblPhotos : grille photos sans bordure + Tableau10 : Abréviations encadré -->
    <style:style style:name="PeTblPhotos" style:family="table"><style:table-properties style:width="17cm" table:align="margins" fo:margin-top="0.2cm" fo:margin-bottom="0.25cm"/></style:style>
    <style:style style:name="PePhotoCol" style:family="table-column"><style:table-column-properties style:column-width="8.5cm"/></style:style>
    <style:style style:name="PeCellNone" style:family="table-cell"><style:table-cell-properties fo:border="none" fo:padding="0.1cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="Tableau10" style:family="table"><style:table-properties style:width="17cm" table:align="margins" fo:margin-top="0.15cm" fo:margin-bottom="0.25cm"/></style:style>
    <style:style style:name="Tableau10.A" style:family="table-column"><style:table-column-properties style:column-width="4.25cm"/></style:style>
    <style:style style:name="Tableau10.B" style:family="table-column"><style:table-column-properties style:column-width="12.75cm"/></style:style>

    <!-- Tableaux Programme détaillé harmonisés (#355269 / #eef3f8 / #94a3b8) -->
    <style:style style:name="PeTblConfig" style:family="table"><style:table-properties style:width="14.5cm" table:align="center" fo:margin-top="0.25cm" fo:margin-bottom="0.35cm"/></style:style>
    <style:style style:name="PeColCfg1" style:family="table-column"><style:table-column-properties style:column-width="3.4cm"/></style:style>
    <style:style style:name="PeColCfg2" style:family="table-column"><style:table-column-properties style:column-width="5.0cm"/></style:style>
    <style:style style:name="PeColCfg3" style:family="table-column"><style:table-column-properties style:column-width="6.1cm"/></style:style>
    <style:style style:name="PeTblProg" style:family="table"><style:table-properties style:width="17cm" table:align="margins" fo:margin-top="0.2cm" fo:margin-bottom="0.35cm"/></style:style>
    <style:style style:name="PeColP1" style:family="table-column"><style:table-column-properties style:column-width="2.20cm"/></style:style>
    <style:style style:name="PeColP2" style:family="table-column"><style:table-column-properties style:column-width="7.00cm"/></style:style>
    <style:style style:name="PeColP3" style:family="table-column"><style:table-column-properties style:column-width="2.20cm"/></style:style>
    <style:style style:name="PeColP4" style:family="table-column"><style:table-column-properties style:column-width="2.70cm"/></style:style>
    <style:style style:name="PeColP5" style:family="table-column"><style:table-column-properties style:column-width="2.90cm"/></style:style>
    <style:style style:name="PeProgRowKeep" style:family="table-row"><style:table-row-properties fo:keep-together="always" style:keep-together="always"/></style:style>
    <style:style style:name="PeProgRowKeepNext" style:family="table-row"><style:table-row-properties fo:keep-together="always" style:keep-together="always" fo:keep-with-next="always"/></style:style>
    <style:style style:name="PeProgHdrBlue" style:family="table-cell"><style:table-cell-properties fo:background-color="${colProgramme}" fo:border="0.5pt solid ${colBordure}" fo:padding="0.12cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeProgCatCell" style:family="table-cell"><style:table-cell-properties fo:background-color="${colFondTableau}" fo:border="0.5pt solid ${colBordure}" fo:padding="0.12cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="PeProgCell" style:family="table-cell"><style:table-cell-properties fo:background-color="#ffffff" fo:border="0.5pt solid ${colBordure}" fo:padding="0.12cm" style:vertical-align="middle"/></style:style>

    <!-- Paragraphes -->
    <style:style style:name="PeCoverInit" style:family="paragraph" style:master-page-name="First_20_Page"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/></style:style>
    <style:style style:name="PeCoverEntite" style:family="paragraph"><style:paragraph-properties fo:text-align="end" fo:margin-bottom="0.12cm"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#000000"/></style:style>
    <style:style style:name="PeCoverMain" style:family="paragraph"><style:paragraph-properties fo:text-align="end" fo:margin-top="0.06cm" fo:margin-bottom="0.14cm"/><style:text-properties fo:font-size="21pt" fo:font-weight="bold" fo:color="#000000"/></style:style>
    <style:style style:name="PeCoverMeta" style:family="paragraph"><style:paragraph-properties fo:text-align="end" fo:margin-bottom="0.08cm"/><style:text-properties fo:font-size="11pt" fo:font-weight="bold" fo:color="#000000"/></style:style>
    <style:style style:name="PeCoverSlogan" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#000000"/></style:style>
    <style:style style:name="PeCoverTitreEval" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.12cm" fo:margin-bottom="0.12cm"/><style:text-properties fo:font-size="13.5pt" fo:font-weight="bold" fo:color="#000000"/></style:style>
    <style:style style:name="PeCoverBoxP" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/></style:style>
    <style:style style:name="PeEvolTitle" style:family="paragraph" style:master-page-name="Standard"><style:paragraph-properties fo:break-before="page" fo:text-align="center" fo:margin-top="0.2cm" fo:margin-bottom="0.8cm"/><style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#000000"/></style:style>
    <style:style style:name="PeT9TxtC" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="11.5pt" fo:color="#000000"/></style:style>
    <style:style style:name="PeT9TxtL" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="11.5pt" fo:color="#000000"/></style:style>
    <style:style style:name="PeProdTitle" style:family="paragraph"><style:paragraph-properties fo:break-before="page" fo:text-align="center" fo:margin-top="0.3cm" fo:margin-bottom="0.8cm"/><style:text-properties style:font-name="Arial" fo:font-size="22pt" fo:font-weight="normal" fo:font-style="normal" fo:color="${colAccent}"/></style:style>
    <style:style style:name="PeT7Lbl" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties style:font-name="Arial" fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#000000"/></style:style>
    <style:style style:name="PeT7Val" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties style:font-name="Arial" fo:font-size="10.5pt" fo:color="#000000"/></style:style>
    <style:style style:name="PeT7Placeholder" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties style:font-name="Arial" fo:font-size="10.5pt" fo:font-style="italic" fo:color="#b2b2b2"/></style:style>
    <style:style style:name="PeSommaireTitre" style:family="paragraph"><style:paragraph-properties fo:break-before="page" fo:margin-bottom="0.5cm"/><style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#000000"/></style:style>
    <style:style style:name="PeSommaireLigne" style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.22cm">
        <style:tab-stops><style:tab-stop style:position="17cm" style:type="right" style:leader-style="dotted" style:leader-text="."/></style:tab-stops>
      </style:paragraph-properties>
      <style:text-properties fo:font-size="11pt" fo:color="#000000"/>
    </style:style>
    <style:style style:name="PeBody" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.15cm" fo:text-align="start"/><style:text-properties fo:font-size="10.5pt" fo:color="#000000"/></style:style>
    <style:style style:name="PeBullet" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.7cm" fo:margin-bottom="0.1cm"/><style:text-properties fo:font-size="10.5pt" fo:color="#000000"/></style:style>
    <style:style style:name="PeCentre" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.15cm"/></style:style>
    <style:style style:name="PeCaption" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0.15cm"/><style:text-properties fo:font-size="9.5pt" fo:font-style="italic" fo:color="#555555"/></style:style>
    <style:style style:name="PeAbrevSigle" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeAbrevSign" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt" fo:color="#334155"/></style:style>
    <style:style style:name="PeProgHdrTxt" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9.5pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="PeProgHdrTxtL" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9.5pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="PeProgCatTxt" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9.5pt" fo:font-weight="bold" fo:color="${colBandeau}"/></style:style>
    <style:style style:name="PeProgTxtBold" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0.05cm"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeProgTxtL" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9pt" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeProgTxtSec" style:family="paragraph"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="8.5pt" fo:color="#475569"/></style:style>
    <style:style style:name="PeProgTxtC" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9pt" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeProgTxtCBold" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="PeDefLabel" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.16cm" fo:margin-bottom="0.02cm"/><style:text-properties style:font-name="Arial" fo:font-size="9.5pt" fo:font-style="italic" style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color" fo:color="#666666"/></style:style>
    <style:style style:name="PeDefBody" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.12cm"/><style:text-properties style:font-name="Arial" fo:font-size="9.5pt" fo:font-style="italic" fo:color="#666666"/></style:style>
    <style:style style:name="PeSommaireLigne2" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.6cm" fo:margin-bottom="0.22cm"><style:tab-stops><style:tab-stop style:position="16.4cm" style:type="right" style:leader-style="dotted" style:leader-text="."/></style:tab-stops></style:paragraph-properties><style:text-properties fo:font-size="10.5pt" fo:color="#000000"/></style:style>
    ${p.stylesXml ?? ""}
  </office:automatic-styles>
  <office:body>
    <office:text>
      <!-- PAGE 1 : COUVERTURE (Tableau8 encadré finement) -->
      <table:table table:name="Tableau8" table:style-name="Tableau8">
        <table:table-column table:style-name="Tableau8.Left"/><table:table-column table:style-name="Tableau8.Right"/>
        <table:table-row>
          <table:table-cell table:style-name="Tableau8.A1" office:value-type="string"><text:p text:style-name="PeCoverInit">${coverLogoXml}</text:p></table:table-cell>
          <table:table-cell table:style-name="Tableau8.D1" office:value-type="string">
            <text:p text:style-name="PeCoverEntite">${xmlEscape(cfg.identite.entite)}</text:p>
            <text:p text:style-name="PeCoverMain">${xmlEscape(p.titreDocument)}</text:p>
            <text:p text:style-name="PeCoverMeta">Auteur : ${xmlEscape(p.auteur || "—")}</text:p>
          </table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:table-cell table:style-name="Tableau8.A1" office:value-type="string"><text:p text:style-name="PeCoverSlogan">${miniLogoXml} ${xmlEscape(cfg.identite.slogan)}</text:p></table:table-cell>
          <table:table-cell table:style-name="Tableau8.D1" office:value-type="string">
            <text:p text:style-name="PeCoverMeta">${xmlEscape(cfg.identite.documentCellule)}</text:p>
            <text:p text:style-name="PeCoverMeta">N°  ${xmlEscape(p.numeroDocument || "AAAAMMJJ_RE_NOM")}</text:p>
            <text:p text:style-name="PeCoverMeta">${xmlEscape(cfg.identite.sigleCellule)}</text:p>
          </table:table-cell>
        </table:table-row>
        <table:table-row>
          <table:table-cell table:style-name="Tableau8.A1" table:number-columns-spanned="2" office:value-type="string"><text:p text:style-name="PeCoverTitreEval">${xmlEscape(p.titreEvaluation)}</text:p></table:table-cell>
          <table:covered-table-cell/>
        </table:table-row>
        <table:table-row table:style-name="Tableau8.8">
          <table:table-cell table:style-name="Tableau8.A8" table:number-columns-spanned="2" office:value-type="string"><text:p text:style-name="PeCoverBoxP">${formeRectXml}${formeTriangleXml}${coverCollageXml}${coverCenterLogoXml}${coverLabelsXml}</text:p></table:table-cell>
          <table:covered-table-cell/>
        </table:table-row>
      </table:table>

      <!-- PAGE 2 : ÉVOLUTION DU DOCUMENT (Tableau9 blanc) -->
      <text:p text:style-name="PeEvolTitle">ÉVOLUTION DU DOCUMENT</text:p>
      <table:table table:name="Tableau9" table:style-name="Tableau9">
        <table:table-column table:style-name="Tableau9.A"/><table:table-column table:style-name="Tableau9.B"/><table:table-column table:style-name="Tableau9.C"/>
        <table:table-row>
          <table:table-cell table:style-name="PeT9H1" office:value-type="string"><text:p text:style-name="PeT9TxtC">Édition</text:p></table:table-cell>
          <table:table-cell table:style-name="PeT9H1" office:value-type="string"><text:p text:style-name="PeT9TxtC">Date</text:p></table:table-cell>
          <table:table-cell table:style-name="PeT9H2" office:value-type="string"><text:p text:style-name="PeT9TxtL">Nature de la modification</text:p></table:table-cell>
        </table:table-row>
        ${evolXml}
      </table:table>

      <!-- PAGE 3 : NOM DU PRODUIT + PHOTOS + TABLEAU 7 -->
      <text:p text:style-name="PeProdTitle">${xmlEscape(p.nomProduit || "NOM DU PRODUIT")}</text:p>
      ${photosXml}
      <table:table table:name="Tableau7" table:style-name="Tableau7">
        <table:table-column table:style-name="Tableau7.A"/><table:table-column table:style-name="Tableau7.B"/>
        ${tableau7Xml}
      </table:table>

      <!-- PAGE 4 : SOMMAIRE -->
      <text:p text:style-name="PeSommaireTitre">Sommaire</text:p>
      ${sommaireXml}

      ${p.corpsXml}
    </office:text>
  </office:body>
</office:document-content>`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${mimetype}"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${images
    .map((i) => `\n  <manifest:file-entry manifest:full-path="${i.href}" manifest:media-type="${i.img.mime}"/>`)
    .join("")}
</manifest:manifest>`;

  const enc = new TextEncoder();
  const entries: EntreeZip[] = [
    { name: "mimetype", data: enc.encode(mimetype), compress: false },
    { name: "META-INF/manifest.xml", data: enc.encode(manifestXml), compress: true },
    { name: "meta.xml", data: enc.encode(metaXml), compress: true },
    { name: "styles.xml", data: enc.encode(stylesXml), compress: true },
    { name: "content.xml", data: enc.encode(contentXml), compress: true },
    ...images.map((i) => ({ name: i.href, data: i.img.data, compress: false })),
  ];
  return construireZip(entries);
}

/**
 * Génère le Programme d'Évaluation (PE) au format LibreOffice Writer (.odt),
 * fidèle à la structure, aux tableaux et aux couleurs de `PE_Modele_BOULANGIX.odt`.
 */
export function genererPeOdt(doc: DocumentModele, pe: DonneesDocumentPE): Uint8Array {
  const cfg = obtenirConfigCellule(doc.celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const aides = cPe.aidesRedaction;

  // Table 10 : Abréviations encadré avec en-tête Sigle | Signification
  const abrevRows =
    pe.abreviations.length > 0
      ? pe.abreviations
      : [
          { sigle: "", signification: "" },
          { sigle: "", signification: "" },
        ];
  const abrevXml = abrevRows
    .map(
      (a) =>
        `<table:table-row><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeAbrevSigle">${xmlEscape(a.sigle)}</text:p></table:table-cell><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeAbrevSign">${xmlEscape(a.signification)}</text:p></table:table-cell></table:table-row>`,
    )
    .join("");

  // Object 2 : Tableau des configurations centré (~14.5cm, en-tête #355269), sans lignes vides superflues
  const cfgRows =
    pe.configurations.length > 0 ? pe.configurations : [{ numero: "", produit: "", nom: "" }];
  const configXml = `<table:table table:name="TableauConfig" table:style-name="PeTblConfig">
    <table:table-column table:style-name="PeColCfg1"/><table:table-column table:style-name="PeColCfg2"/><table:table-column table:style-name="PeColCfg3"/>
    <table:table-header-rows>
      <table:table-row>
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">N° de configuration</text:p></table:table-cell>
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Produit</text:p></table:table-cell>
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Nom</text:p></table:table-cell>
      </table:table-row>
    </table:table-header-rows>
    ${cfgRows
      .map(
        (cf) =>
          `<table:table-row><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeProgTxtCBold">${xmlEscape(cf.numero)}</text:p></table:table-cell><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeProgTxtC">${xmlEscape(cf.produit)}</text:p></table:table-cell><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeProgTxtC">${xmlEscape(cf.nom)}</text:p></table:table-cell></table:table-row>`,
      )
      .join("")}
  </table:table>`;

  // Object 1 : Programme détaillé harmonisé (#355269 uniforme, catégories #eef3f8 texte #355269, bordures #94a3b8)
  const progRowsXml = pe.criteresParCategorie
    .map((g) => {
      const lignes =
        g.criteres.length > 0
          ? g.criteres
          : [{ intitule: "", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" }];
      return lignes
        .map((cr, idx) => {
          const rowStyle = idx < lignes.length - 1 ? "PeProgRowKeepNext" : "PeProgRowKeep";
          const catCell =
            idx === 0
              ? `<table:table-cell table:style-name="PeProgCatCell" table:number-rows-spanned="${lignes.length}" office:value-type="string"><text:p text:style-name="PeProgCatTxt">${xmlEscape(g.libelle)}</text:p></table:table-cell>`
              : `<table:covered-table-cell/>`;
          const essaiContent =
            cr.intitule || cr.methodologie
              ? `${cr.intitule ? `<text:p text:style-name="${cr.methodologie ? "PeProgTxtBold" : "PeProgTxtL"}">${xmlEscape(cr.intitule)}</text:p>` : ""}${cr.methodologie ? `<text:p text:style-name="PeProgTxtSec">${xmlEscape(cr.methodologie)}</text:p>` : ""}`
              : `<text:p text:style-name="PeProgTxtL"/>`;
          return `<table:table-row table:style-name="${rowStyle}">${catCell}<table:table-cell table:style-name="PeProgCell" office:value-type="string">${essaiContent}</table:table-cell><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeProgTxtC">${xmlEscape(cr.configuration)}</text:p></table:table-cell><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeProgTxtC">${xmlEscape(cr.mesures)}</text:p></table:table-cell><table:table-cell table:style-name="PeProgCell" office:value-type="string"><text:p text:style-name="PeProgTxtC">${xmlEscape(cr.materielNecessaire)}</text:p></table:table-cell></table:table-row>`;
        })
        .join("");
    })
    .join("");

  const progTableXml = `<table:table table:name="TableauProgramme" table:style-name="PeTblProg">
    <table:table-column table:style-name="PeColP1"/><table:table-column table:style-name="PeColP2"/><table:table-column table:style-name="PeColP3"/><table:table-column table:style-name="PeColP4"/><table:table-column table:style-name="PeColP5"/>
    <table:table-header-rows>
      <table:table-row table:style-name="PeProgRowKeepNext">
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Item</text:p></table:table-cell>
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Essais (méthodologie/description)</text:p></table:table-cell>
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Configuration</text:p></table:table-cell>
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Mesures/relevés</text:p></table:table-cell>
        <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Matériel nécessaire</text:p></table:table-cell>
      </table:table-row>
    </table:table-header-rows>
    ${progRowsXml}
  </table:table>`;

  const defsXml = pe.criteresParCategorie
    .map(
      (g) =>
        `<text:p text:style-name="PeDefLabel">${xmlEscape(g.titrePe)} :</text:p><text:p text:style-name="PeDefBody">${xmlEscape(g.description)}</text:p>`,
    )
    .join("");

  const corpsXml = `      <!-- PAGES 5+ : SECTIONS 1 À 10 -->
      <text:h text:style-name="Heading1Break" text:outline-level="1">1 - Destinataires</text:h>
      <text:p text:style-name="PeBody">Diffusion externe :</text:p>
      ${(pe.destinatairesExternes.length > 0 ? pe.destinatairesExternes : ["A REMPLIR"]).map((d) => `<text:p text:style-name="PeBullet">• ${xmlEscape(d)}</text:p>`).join("")}
      <text:p text:style-name="PeBody">Diffusion interne :</text:p>
      ${(pe.destinatairesInternes.length > 0 ? pe.destinatairesInternes : [`A REMPLIR (FORMAT : ${cfg.identite.formatDiffusionInterne})`]).map((d) => `<text:p text:style-name="PeBullet">• ${xmlEscape(d)}</text:p>`).join("")}

      <text:h text:style-name="Heading_20_1" text:outline-level="1">2 - Références</text:h>
      ${pe.referencesDoc.length > 0 ? pe.referencesDoc.map((r, i) => `<text:p text:style-name="PeBody">[${i + 1}] ${xmlEscape(r)}</text:p>`).join("") : `<text:p text:style-name="PeBody">—</text:p>`}

      <text:h text:style-name="Heading_20_1" text:outline-level="1">3 - Abréviations</text:h>
      <table:table table:name="Tableau10" table:style-name="Tableau10">
        <table:table-column table:style-name="Tableau10.A"/><table:table-column table:style-name="Tableau10.B"/>
        <table:table-header-rows>
          <table:table-row>
            <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxt">Sigle</text:p></table:table-cell>
            <table:table-cell table:style-name="PeProgHdrBlue" office:value-type="string"><text:p text:style-name="PeProgHdrTxtL">Signification</text:p></table:table-cell>
          </table:table-row>
        </table:table-header-rows>
        ${abrevXml}
      </table:table>

      <text:h text:style-name="Heading_20_1" text:outline-level="1">4 - Contexte général</text:h>
      ${paras(pe.contexteGeneral, "PeBody", aides.contexteGeneral)}

      <text:h text:style-name="Heading_20_1" text:outline-level="1">5 - Description du matériel</text:h>
      ${paras(pe.descriptionMateriel, "PeBody", aides.descriptionMateriel)}

      <text:h text:style-name="Heading_20_1" text:outline-level="1">6 - Programme détaillé des essais</text:h>
      ${paras(pe.objectifGeneral, "PeBody", aides.programmeEssais)}
      ${configXml}
      ${progTableXml}
      ${defsXml}

      <text:h text:style-name="Heading1Break" text:outline-level="1">7 - Objectifs calendaires</text:h>
      ${paras(pe.objectifsCalendaires, "PeBody", aides.objectifsCalendaires)}

      <text:h text:style-name="Heading_20_1" text:outline-level="1">8 - Contraintes chronologiques des essais</text:h>
      ${paras(pe.contraintesChronologiques, "PeBody", aides.contraintesChronologiques)}

      <text:h text:style-name="Heading_20_1" text:outline-level="1">9 - Convention de preuve entre les 2 parties</text:h>
      ${paras(pe.conventionPreuve, "PeBody", aides.conventionPreuve)}

      <text:h text:style-name="Heading_20_1" text:outline-level="1">10 - Annexes</text:h>
      ${paras(pe.annexesTexte, "PeBody", "—")}`;

  return construireOdtEvaluation(doc, {
    titreDocument: cPe.titre,
    titreMeta: `${cPe.titre} — ${pe.nomProjet || doc.titre}`,
    auteur: pe.auteur,
    numeroDocument: pe.numeroDocument,
    titreEvaluation: pe.titreEvaluation || pe.nomProjet,
    evolutions: pe.evolutions,
    nomProduit: pe.nomProduit || pe.nomProjet,
    photos: pe.photos,
    metaRows: [
      ["Fabricant", pe.fabricant, "Nom du fabricant"],
      ["Références", pe.referencesProduit, "Référence fabricant"],
      ["Version testée", pe.versionTestee, "Version précise du produit"],
      ["Date des essais", pe.dateEssais, "jj / mm / aaaa"],
      ["Testeurs", pe.testeurs, "Noms des personnels ayant réalisé les tests"],
      ["Numéro de rapport", pe.numeroDocument, "AAAAMMJJ_RE_NOM"],
    ],
    sommaire: [
      { titre: "1 - Destinataires", page: 5 },
      { titre: "2 - Références", page: 5 },
      { titre: "3 - Abréviations", page: 5 },
      { titre: "4 - Contexte général", page: 5 },
      { titre: "5 - Description du matériel", page: 5 },
      { titre: "6 - Programme détaillé des essais", page: 5 },
      { titre: "7 - Objectifs calendaires", page: 6 },
      { titre: "8 - Contraintes chronologiques des essais", page: 6 },
      { titre: "9 - Convention de preuve entre les 2 parties", page: 6 },
      { titre: "10 - Annexes", page: 6 },
    ],
    corpsXml,
  });
}
