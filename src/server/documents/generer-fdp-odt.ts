import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import { LIMITES_FDP, tronquerListe, tronquerTexte } from "@/lib/documents/fdp-mise-en-page";
import { LIBELLE_STATUT_FDP } from "@/lib/documents/fiche-produit";
import type { DocumentModele, DonneesDocumentFDP } from "@/lib/documents/types";
import { chargerImageConfig, decoderImageDataUrl, type ImageChargee } from "./assets";
import { construireZip, xmlEscape, type EntreeZip } from "./zip-odf";

type CleIcone = keyof typeof CONFIG_ORGANISATION.fdp.icones;

/**
 * Fiche Descriptive Produit au format LibreOffice Writer (.odt) :
 * une page A4 structurée en cadres colorés, fidèle au modèle officiel.
 */
export function genererFdpOdt(doc: DocumentModele, fdp: DonneesDocumentFDP): Uint8Array {
  const cfg = obtenirConfigCellule(doc.celluleId);
  const c = CONFIG_ORGANISATION.fdp.couleurs;
  const aides = CONFIG_ORGANISATION.fdp.aidesRedaction;
  const mimetype = "application/vnd.oasis.opendocument.text";

  const images: { href: string; img: ImageChargee }[] = [];
  const icone = (cle: CleIcone): string => {
    const img = chargerImageConfig(CONFIG_ORGANISATION.fdp.icones[cle].pdf);
    if (!img) return "";
    const href = `Pictures/fdp-${cle}.${img.ext}`;
    if (!images.some((i) => i.href === href)) images.push({ href, img });
    return `<draw:frame draw:style-name="FdpImg" draw:name="Icone_${cle}" text:anchor-type="as-char" svg:width="0.42cm" svg:height="0.42cm"><draw:image xlink:href="${href}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame> `;
  };

  const photo = decoderImageDataUrl(fdp.photoDataUrl);
  let photoXml = `<text:p text:style-name="FdpPhotoVide">PHOTO</text:p><text:p text:style-name="FdpPhotoVide">DU</text:p><text:p text:style-name="FdpPhotoVide">PRODUIT</text:p>`;
  if (photo) {
    images.push({ href: `Pictures/fdp-photo.${photo.ext}`, img: photo });
    const ratio = photo.width / Math.max(1, photo.height);
    let w = 3.8;
    let h = w / ratio;
    if (h > 3.4) {
      h = 3.4;
      w = h * ratio;
    }
    photoXml = `<text:p text:style-name="FdpCentre"><draw:frame draw:style-name="FdpImg" draw:name="PhotoProduit" text:anchor-type="as-char" svg:width="${w.toFixed(2)}cm" svg:height="${h.toFixed(2)}cm"><draw:image xlink:href="Pictures/fdp-photo.${photo.ext}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>`;
  }

  const p = (style: string, texte: string) => `<text:p text:style-name="${style}">${xmlEscape(texte)}</text:p>`;
  const titre = (texte: string, couleurStyle = "FdpTitre", cle?: CleIcone) =>
    `<text:p text:style-name="${couleurStyle}">${cle ? icone(cle) : ""}${xmlEscape(texte)}</text:p>`;
  const champ = (libelle: string, valeur: string) =>
    `<text:p text:style-name="FdpChamp"><text:span text:style-name="FdpGras">${xmlEscape(libelle)} :</text:span> ${xmlEscape(valeur)}</text:p>`;
  const liste = (elements: string[], max: number, aide: string) => {
    const l = tronquerListe(elements, max);
    return l.length > 0 ? l.map((e) => p("FdpTexte", `- ${e}`)).join("") : p("FdpAide", aide);
  };
  const texte = (valeur: string, max: number, aide: string) =>
    valeur.trim()
      ? tronquerTexte(valeur, max)
          .split("\n")
          .map((l) => p("FdpTexte", l))
          .join("")
      : p("FdpAide", aide);

  const etoiles = (note: number | null) => {
    if (note === null) return "☆☆☆☆☆";
    const pleines = Math.floor(note);
    return "★".repeat(pleines) + "☆".repeat(5 - pleines);
  };

  const statut = CONFIG_ORGANISATION.fdp.statuts[fdp.statut];
  const id = fdp.identification;
  const cellule = (style: string, contenu: string, attrs = "") =>
    `<table:table-cell table:style-name="${style}" office:value-type="string"${attrs}>${contenu}</table:table-cell>`;

  // Identification (tableau imbriqué)
  const identificationXml = `<table:table table:name="FdpIdentification" table:style-name="FdpTblImbrique">
    <table:table-column table:style-name="FdpColId1"/><table:table-column table:style-name="FdpColId2"/><table:table-column table:style-name="FdpColId3"/><table:table-column table:style-name="FdpColId4"/>
    <table:table-row>
      ${cellule("FdpCelId", champ("Nom du matériel", tronquerTexte(id.nomMateriel, 60)))}
      ${cellule("FdpCelId", champ("Référence", id.reference))}
      ${cellule("FdpCelId", champ("Version", id.version))}
      ${cellule("FdpCelId", `<text:p text:style-name="FdpStatutTitre">STATUT</text:p><text:p text:style-name="FdpStatut"><text:span text:style-name="FdpPastille">●</text:span> ${xmlEscape(statut.libelle)}</text:p>`, ' table:number-rows-spanned="2"')}
    </table:table-row>
    <table:table-row>
      ${cellule("FdpCelId", champ("Catégorie", id.categorie), ' table:number-columns-spanned="2"')}<table:covered-table-cell/>
      ${cellule("FdpCelId", champ("N° de rapport", id.numeroRapport))}
      <table:covered-table-cell/>
    </table:table-row>
  </table:table>`;

  const evaluationsXml = `<table:table table:name="FdpEvaluation" table:style-name="FdpTblImbrique">
    <table:table-column table:style-name="FdpColEv1"/><table:table-column table:style-name="FdpColEv2"/><table:table-column table:style-name="FdpColEv3"/>
    <table:table-row>
      ${cellule("FdpCelEvHdr", p("FdpEvHdr", "CRITÈRE"))}${cellule("FdpCelEvHdr", p("FdpEvHdrC", "ÉVALUATION"))}${cellule("FdpCelEvHdr", p("FdpEvHdrC", "COMMENTAIRE"))}
    </table:table-row>
    ${fdp.evaluations
      .map(
        (e) =>
          `<table:table-row>${cellule("FdpCelEv", p("FdpEvCrit", e.critere))}${cellule("FdpCelEv", `<text:p text:style-name="FdpEtoiles">${etoiles(e.note)}</text:p>`)}${cellule("FdpCelEv", p("FdpEvCom", tronquerTexte(e.commentaire, LIMITES_FDP.commentaire)))}</table:table-row>`,
      )
      .join("")}
    <table:table-row>${cellule("FdpCelEv", p("FdpEvCrit", "PRIX"))}${cellule("FdpCelEv", p("FdpEvPrix", fdp.prix.montant || "€"))}${cellule("FdpCelEv", p("FdpEvCom", tronquerTexte(fdp.prix.commentaire, LIMITES_FDP.commentaire)))}</table:table-row>
  </table:table>`;

  const fortsLimitesXml = `<table:table table:name="FdpFortsLimites" table:style-name="FdpTblImbrique">
    <table:table-column table:style-name="FdpColFL"/><table:table-column table:style-name="FdpColFL"/>
    <table:table-row table:style-name="FdpRowFL">
      ${cellule("FdpCelForts", titre("8. POINTS FORTS", "FdpTitreVert", "pointsForts") + liste(fdp.pointsForts, LIMITES_FDP.pointsForts, aides.pointsForts))}
      ${cellule("FdpCelLimites", titre("9. LIMITES", "FdpTitreOrange", "limites") + liste(fdp.limites, LIMITES_FDP.limites, aides.limites))}
    </table:table-row>
  </table:table>`;

  const docs = fdp.documents;
  const coche = (ok: boolean) => (ok ? "☒" : "☐");
  const documentsXml = `<text:p text:style-name="FdpBandeauDocs"><text:span text:style-name="FdpGras">13. DOCUMENTS ASSOCIES</text:span><text:tab/>${coche(Boolean(docs.noticeUtilisateur))} Notice utilisateur${docs.noticeUtilisateur ? ` (${xmlEscape(docs.noticeUtilisateur)})` : ""}<text:tab/>${coche(Boolean(docs.rapportEssais))} Rapport d’essais${docs.rapportEssais ? ` (${xmlEscape(docs.rapportEssais)})` : ""}<text:tab/>${coche(docs.autres.length > 0)} Autres${docs.autres.length > 0 ? ` : ${xmlEscape(docs.autres.join(", "))}` : ""}</text:p>`;

  const tableId = `FDP_${doc.reference.replace(/[^A-Za-z0-9_-]/g, "_")}`;

  const corps = `
      <table:table table:name="${xmlEscape(tableId)}" table:style-name="FdpTbl">
        <table:table-column table:style-name="FdpColEntete"/><table:table-column table:style-name="FdpColPhoto"/>
        <table:table-row>
          ${cellule("FdpCelBandeau", p("FdpBandeauTitre", CONFIG_ORGANISATION.fdp.titre))}
          ${cellule("FdpCelPhoto", photoXml, ' table:number-rows-spanned="2"')}
        </table:table-row>
        <table:table-row>
          ${cellule("FdpCelIdentification", titre("1. IDENTIFICATION") + identificationXml)}
          <table:covered-table-cell/>
        </table:table-row>
      </table:table>
      <text:p text:style-name="FdpEspace"/>
      <table:table table:name="FdpLigne2" table:style-name="FdpTbl">
        <table:table-column table:style-name="FdpCol3"/><table:table-column table:style-name="FdpCol3"/><table:table-column table:style-name="FdpCol3"/>
        <table:table-row table:style-name="FdpRowL2">
          ${cellule(
            "FdpCelBlanc",
            titre("2. FABRICANT", "FdpTitre", "fabricant") +
              champ("Nom", fdp.fabricant.nom) +
              champ("Pays", fdp.fabricant.pays) +
              champ("Site internet", fdp.fabricant.site) +
              champ("Garantie", tronquerTexte(fdp.fabricant.garantie, 90)) +
              champ("Support technique", fdp.fabricant.support),
          )}
          ${cellule(
            "FdpCelBlanc",
            titre("3. POINT DE CONTACT", "FdpTitre", "contact") +
              champ("Distributeur", fdp.contact.distributeur) +
              champ("Site internet", fdp.contact.site) +
              champ("Nom", fdp.contact.nom) +
              champ("Fonction", fdp.contact.fonction) +
              champ("TPH", fdp.contact.telephone) +
              champ("E-mail", fdp.contact.email),
          )}
          ${cellule("FdpCelBlanc", titre("4. DOMAINES") + (fdp.domaines.length > 0 ? tronquerListe(fdp.domaines, LIMITES_FDP.domaines).map((d) => p("FdpTexte", `- ${d}`)).join("") : p("FdpTexte", "-")))}
        </table:table-row>
      </table:table>
      <text:p text:style-name="FdpEspace"/>
      <table:table table:name="FdpPresentation" table:style-name="FdpTbl">
        <table:table-column table:style-name="FdpColPleine"/>
        <table:table-row table:style-name="FdpRowPres">
          ${cellule("FdpCelGris", titre("5. PRESENTATION", "FdpTitre", "presentation") + texte(fdp.presentation, LIMITES_FDP.presentation, aides.presentation))}
        </table:table-row>
      </table:table>
      <text:p text:style-name="FdpEspace"/>
      <table:table table:name="FdpCentre" table:style-name="FdpTbl">
        <table:table-column table:style-name="FdpColCaract"/><table:table-column table:style-name="FdpColDroite"/>
        <table:table-row table:style-name="FdpRowCentre">
          ${cellule("FdpCelBlanc", titre("6. CARACTÉRISTIQUES TECHNIQUES", "FdpTitre", "caracteristiques") + liste(fdp.caracteristiques, LIMITES_FDP.caracteristiques, aides.caracteristiques))}
          ${cellule("FdpCelSansBord", `<text:p text:style-name="FdpTitreCadre">${icone("resultats")}7. RÉSULTATS DE L’ÉVALUATION</text:p>${evaluationsXml}<text:p text:style-name="FdpEspace"/>${fortsLimitesXml}`)}
        </table:table-row>
      </table:table>
      <text:p text:style-name="FdpEspace"/>
      <table:table table:name="FdpLigne5" table:style-name="FdpTbl">
        <table:table-column table:style-name="FdpCol3"/><table:table-column table:style-name="FdpCol3"/><table:table-column table:style-name="FdpCol3"/>
        <table:table-row table:style-name="FdpRowL5">
          ${cellule("FdpCelBlanc", titre("10. CONDITIONS D’EMPLOI") + liste(fdp.conditionsEmploi, LIMITES_FDP.conditionsEmploi, aides.conditionsEmploi))}
          ${cellule("FdpCelMauve", titre("11. RETOUR D’EXPERIENCE DES OPERATEURS", "FdpTitreMauve") + texte(fdp.retourOperateurs, LIMITES_FDP.retourOperateurs, aides.retourOperateurs))}
          ${cellule("FdpCelBleu", titre("12. AVIS CELLULE", "FdpTitreBleu") + texte(fdp.avisCellule, LIMITES_FDP.avisCellule, aides.avisCellule))}
        </table:table-row>
      </table:table>
      <text:p text:style-name="FdpEspace"/>
      <table:table table:name="FdpDocuments" table:style-name="FdpTbl">
        <table:table-column table:style-name="FdpColPleine"/>
        <table:table-row>
          ${cellule("FdpCelBandeau", documentsXml)}
        </table:table-row>
      </table:table>
      <text:p text:style-name="FdpMaj">${xmlEscape(`${LIBELLE_STATUT_FDP[fdp.statut]} · Mise à jour automatique${fdp.misAJourLe ? ` le ${fdp.misAJourLe}` : ""} · ${doc.reference}`)}</text:p>`;

  const col = (nom: string, cm: number) =>
    `<style:style style:name="${nom}" style:family="table-column"><style:table-column-properties style:column-width="${cm}cm"/></style:style>`;
  const ligne = (nom: string, cm: number) =>
    `<style:style style:name="${nom}" style:family="table-row"><style:table-row-properties style:min-row-height="${cm}cm"/></style:style>`;
  const cel = (nom: string, fond: string, bord: string, padding = "0.12cm") =>
    `<style:style style:name="${nom}" style:family="table-cell"><style:table-cell-properties fo:background-color="${fond}" fo:border="${bord}" fo:padding="${padding}" style:vertical-align="top"/></style:style>`;
  const para = (nom: string, props: string, texteProps: string) =>
    `<style:style style:name="${nom}" style:family="paragraph"><style:paragraph-properties ${props}/><style:text-properties ${texteProps}/></style:style>`;
  const bordBleu = `0.5pt solid ${c.bordure}`;

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:font-face-decls>
    <style:font-face style:name="Liberation Sans" svg:font-family="&apos;Liberation Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
    <style:font-face style:name="DejaVu Sans" svg:font-family="&apos;DejaVu Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
  </office:font-face-decls>
  <office:automatic-styles>
    <style:style style:name="FdpTbl" style:family="table"><style:table-properties style:width="19cm" table:align="center" table:border-model="separating"/></style:style>
    <style:style style:name="FdpTblImbrique" style:family="table"><style:table-properties table:align="margins" table:border-model="collapsing"/></style:style>
    ${col("FdpColEntete", 14.7)}${col("FdpColPhoto", 4.3)}${col("FdpCol3", 6.33)}${col("FdpColPleine", 19)}${col("FdpColCaract", 6.3)}${col("FdpColDroite", 12.7)}
    ${col("FdpColId1", 4.6)}${col("FdpColId2", 3.4)}${col("FdpColId3", 2.8)}${col("FdpColId4", 3.6)}
    ${col("FdpColEv1", 3)}${col("FdpColEv2", 3.4)}${col("FdpColEv3", 6.1)}${col("FdpColFL", 6.25)}
    ${ligne("FdpRowL2", 3.2)}${ligne("FdpRowPres", 2.6)}${ligne("FdpRowCentre", 11.2)}${ligne("FdpRowFL", 5.2)}${ligne("FdpRowL5", 3)}
    ${cel("FdpCelBandeau", c.bandeau, "none", "0.15cm")}
    ${cel("FdpCelPhoto", "#ffffff", `0.5pt solid #000000`)}
    ${cel("FdpCelIdentification", c.identification, "none")}
    ${cel("FdpCelId", c.identification, `0.5pt solid ${c.bordure}`, "0.08cm")}
    ${cel("FdpCelBlanc", "#ffffff", bordBleu)}
    ${cel("FdpCelSansBord", "#ffffff", "none", "0cm")}
    ${cel("FdpCelGris", c.presentation, "none")}
    ${cel("FdpCelEvHdr", "#ffffff", `0.5pt solid ${c.bordure}`, "0.08cm")}
    ${cel("FdpCelEv", "#ffffff", `0.5pt solid ${c.bordure}`, "0.08cm")}
    ${cel("FdpCelForts", c.pointsForts, `0.75pt solid ${c.pointsFortsTitre}`)}
    ${cel("FdpCelLimites", c.limites, `0.75pt solid ${c.limitesTitre}`)}
    ${cel("FdpCelMauve", c.retourOperateurs, `0.75pt solid ${c.retourOperateursTitre}`)}
    ${cel("FdpCelBleu", c.avisCellule, `0.75pt solid ${c.avisCelluleTitre}`)}
    <style:style style:name="FdpImg" style:family="graphic"><style:graphic-properties fo:margin="0cm" style:vertical-pos="middle" style:vertical-rel="text"/></style:style>
    ${para("FdpBandeauTitre", 'fo:text-align="center" fo:margin="0cm"', 'fo:font-size="16pt" fo:font-weight="bold" fo:color="#ffffff"')}
    ${para("FdpBandeauDocs", 'fo:margin="0cm"', 'fo:font-size="8.5pt" fo:color="#ffffff"')}
    ${para("FdpTitre", 'fo:margin-top="0cm" fo:margin-bottom="0.08cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${c.bandeau}"`)}
    ${para("FdpTitreCadre", 'fo:margin-top="0cm" fo:margin-bottom="0.06cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${c.bandeau}"`)}
    ${para("FdpTitreVert", 'fo:margin-bottom="0.08cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${c.pointsFortsTitre}"`)}
    ${para("FdpTitreOrange", 'fo:margin-bottom="0.08cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${c.limitesTitre}"`)}
    ${para("FdpTitreMauve", 'fo:margin-bottom="0.08cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${c.retourOperateursTitre}"`)}
    ${para("FdpTitreBleu", 'fo:margin-bottom="0.08cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${c.avisCelluleTitre}"`)}
    ${para("FdpChamp", 'fo:margin-bottom="0.05cm"', 'fo:font-size="8pt" fo:color="#000000"')}
    ${para("FdpTexte", 'fo:margin-bottom="0.04cm"', 'fo:font-size="8pt" fo:color="#000000"')}
    ${para("FdpAide", 'fo:margin-bottom="0.04cm"', 'fo:font-size="8pt" fo:font-style="italic" fo:color="#b2b2b2"')}
    ${para("FdpStatutTitre", 'fo:text-align="center" fo:margin="0cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${c.bandeau}"`)}
    ${para("FdpStatut", 'fo:text-align="center" fo:margin-top="0.06cm"', `fo:font-size="8.5pt" fo:font-weight="bold" fo:color="${statut.couleur}"`)}
    ${para("FdpPhotoVide", 'fo:text-align="center" fo:margin="0cm"', 'fo:font-size="9pt" fo:color="#b2b2b2"')}
    ${para("FdpCentre", 'fo:text-align="center" fo:margin="0cm"', 'fo:font-size="8pt"')}
    ${para("FdpEvHdr", 'fo:margin="0cm"', `fo:font-size="8pt" fo:font-weight="bold" fo:color="#000000"`)}
    ${para("FdpEvHdrC", 'fo:text-align="center" fo:margin="0cm"', `fo:font-size="8pt" fo:font-weight="bold" fo:color="#000000"`)}
    ${para("FdpEvCrit", 'fo:margin="0cm"', 'fo:font-size="7.5pt" fo:color="#000000"')}
    ${para("FdpEvCom", 'fo:margin="0cm"', 'fo:font-size="7.5pt" fo:color="#000000"')}
    ${para("FdpEvPrix", 'fo:text-align="center" fo:margin="0cm"', 'fo:font-size="8pt" fo:font-weight="bold" fo:color="#000000"')}
    ${para("FdpEtoiles", 'fo:text-align="center" fo:margin="0cm"', 'style:font-name="DejaVu Sans" fo:font-size="11pt" fo:color="#e6a700"')}
    ${para("FdpEspace", 'fo:margin="0cm" fo:line-height="0.12cm"', 'fo:font-size="2pt"')}
    ${para("FdpMaj", 'fo:text-align="end" fo:margin-top="0.1cm"', 'fo:font-size="7pt" fo:font-style="italic" fo:color="#64748b"')}
    <style:style style:name="FdpGras" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="FdpPastille" style:family="text"><style:text-properties fo:font-size="12pt" fo:color="${statut.couleur}"/></style:style>
  </office:automatic-styles>
  <office:body>
    <office:text>${corps}
    </office:text>
  </office:body>
</office:document-content>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2">
  <office:font-face-decls>
    <style:font-face style:name="Liberation Sans" svg:font-family="&apos;Liberation Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
    <style:font-face style:name="DejaVu Sans" svg:font-family="&apos;DejaVu Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
  </office:font-face-decls>
  <office:styles>
    <style:default-style style:family="paragraph">
      <style:paragraph-properties fo:margin-bottom="0.05cm">
        <style:tab-stops><style:tab-stop style:position="5.2cm"/><style:tab-stop style:position="10.2cm"/><style:tab-stop style:position="14.4cm"/></style:tab-stops>
      </style:paragraph-properties>
      <style:text-properties style:font-name="Liberation Sans" fo:font-size="8pt" fo:color="#000000"/>
    </style:default-style>
  </office:styles>
  <office:automatic-styles>
    <style:page-layout style:name="pmFdp">
      <style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin-top="1cm" fo:margin-bottom="0.8cm" fo:margin-left="1cm" fo:margin-right="1cm"/>
    </style:page-layout>
  </office:automatic-styles>
  <office:master-styles>
    <style:master-page style:name="Standard" style:page-layout-name="pmFdp"/>
  </office:master-styles>
</office:document-styles>`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${mimetype}"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${images
    .map((i) => `\n  <manifest:file-entry manifest:full-path="${i.href}" manifest:media-type="${i.img.mime}"/>`)
    .join("")}
</manifest:manifest>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(`${CONFIG_ORGANISATION.fdp.titre} — ${id.nomMateriel}`)}</dc:title>
    <dc:subject>${xmlEscape(doc.sousTitre)}</dc:subject>
    <meta:generator>${xmlEscape(cfg.identite.nomApplication)} ODT 1.2</meta:generator>
    <dc:date>${xmlEscape(doc.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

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
