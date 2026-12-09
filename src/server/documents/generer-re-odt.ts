import "server-only";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { formaterNoteRE, symboleComparatif } from "@/lib/documents/rapport-evaluation";
import type { DocumentModele, DonneesDocumentRE } from "@/lib/documents/types";
import { construireOdtEvaluation, paras } from "./generer-pe-odt";
import { xmlEscape } from "./zip-odf";

const cellule = (style: string, contenu: string, attrs = "") =>
  `<table:table-cell table:style-name="${style}" office:value-type="string"${attrs}>${contenu}</table:table-cell>`;
const p = (style: string, texte: string) => `<text:p text:style-name="${style}">${xmlEscape(texte)}</text:p>`;

/**
 * Génère le Rapport d'Évaluation (RE) au format LibreOffice Writer (.odt),
 * fidèle à la structure de `RE_Modele_BOULANGIX.odt` (12 parties, mêmes pages liminaires que le PE).
 */
export function genererReOdt(doc: DocumentModele, re: DonneesDocumentRE): Uint8Array {
  const cRe = CONFIG_ORGANISATION.re;
  const sec = cRe.sections;
  const aides = cRe.aidesRedaction;
  const echelle = cRe.echelleComparatif;

  const texteOuAide = (texte: string, aide: string) => (texte.trim() ? paras(texte, "PeBody") : p("ReAide", aide));
  const puces = (items: string[], vide: string) =>
    (items.length > 0 ? items : [vide]).map((d) => p("ReBullet", `◦  ${d}`)).join("");
  const note = (n: number | null, sur: number) => (n !== null ? `${formaterNoteRE(n)}/${sur}` : `/${sur}`);
  const niveau = (n: number | null) => {
    const e = echelle.findIndex((x) => x.valeur === n);
    return e >= 0
      ? `<text:p text:style-name="ReTxtC"><text:span text:style-name="ReNiv${e}">${xmlEscape(symboleComparatif(n))}</text:span></text:p>`
      : p("ReTxtCGris", "- / +");
  };

  // 6. Couleurs des commentaires : un style de texte par couleur de la palette
  const paletteCom: string[] = [cRe.couleursCommentaires.cellule, ...cRe.couleursCommentaires.operateurs];
  const styleCom = (couleur: string) => `ReCom${Math.max(0, paletteCom.indexOf(couleur))}`;
  const commentairesXml = (cr: DonneesDocumentRE["categories"][number]["criteres"][number]) => {
    const lignes = [
      ...(cr.resume ? cr.resume.split(/\r?\n/).map((l) => p("ReTxtL", l)) : []),
      ...cr.commentaires.map(
        (c) =>
          `<text:p text:style-name="${cr.resume ? "ReTxtLPetit" : "ReTxtL"}"><text:span text:style-name="${styleCom(c.couleur)}G">${xmlEscape(c.etiquette)} :</text:span> <text:span text:style-name="${styleCom(c.couleur)}">${xmlEscape(c.texte)}</text:span></text:p>`,
      ),
    ];
    return lignes.length > 0 ? lignes.join("") : p("ReTxtL", "");
  };
  const legendeXml =
    re.legendeCommentaires.length > 0
      ? `<text:p text:style-name="ReLegende">Légende des commentaires : ${re.legendeCommentaires
          .map((l) => `<text:span text:style-name="${styleCom(l.couleur)}G">■ ${xmlEscape(l.libelle)}</text:span>`)
          .join("   ")}</text:p>`
      : "";

  // 6. Résultats détaillés
  const resultatsXml = re.categories
    .map((cat, ci) => {
      const lignes = cat.criteres.length > 0 ? cat.criteres : [{ id: "vide", intitule: "", note: null, nbNotes: 0, notes: [], resume: "", commentaires: [] }];
      return `<text:h text:style-name="ReH2" text:outline-level="2">6.${ci + 1}.  ${xmlEscape(cat.titre)}</text:h>
      ${cat.description ? paras(cat.description, "PeBody") : p("ReAide", aides.descriptionCategorie)}
      <table:table table:name="ReResultats${ci + 1}" table:style-name="ReTbl">
        <table:table-column table:style-name="ReColCrit"/><table:table-column table:style-name="ReColNote"/><table:table-column table:style-name="ReColCom"/>
        <table:table-header-rows><table:table-row>
          ${cellule("ReCell", p("ReTxtCBold", cat.colonneLibre === "Mesure" ? "Critère" : "Critères"))}
          ${cellule("ReCell", p("ReTxtCBold", "Note /5"))}
          ${cellule("ReCell", p("ReTxtCBold", cat.colonneLibre))}
        </table:table-row></table:table-header-rows>
        ${lignes
          .map(
            (cr) =>
              `<table:table-row>${cellule("ReCell", p("ReTxtL", cr.intitule))}${cellule("ReCell", p("ReTxtC", note(cr.note, 5)))}${cellule("ReCell", commentairesXml(cr))}</table:table-row>`,
          )
          .join("")}
      </table:table>`;
    })
    .join("");

  // 7. Cadre fournisseur
  const fournisseurXml = `<table:table table:name="ReFournisseur" table:style-name="ReTblFourn">
    <table:table-column table:style-name="ReColFournL"/><table:table-column table:style-name="ReColFournR"/>
    ${re.fournisseur
      .map(
        (f) =>
          `<table:table-row>${cellule("ReCellBleu", p("ReTxtBlanc", `${f.libelle} :${f.cle === "prixTTC" ? "  TTC" : ""}`))}${cellule("ReCell", p("ReTxtL", f.valeur))}</table:table-row>`,
      )
      .join("")}
  </table:table>`;

  // 9. Analyse comparative
  const comparatifXml = `<table:table table:name="ReComparatif" table:style-name="ReTbl">
    <table:table-column table:style-name="ReColTiers"/><table:table-column table:style-name="ReColTiers"/><table:table-column table:style-name="ReColTiers"/>
    <table:table-header-rows><table:table-row>
      ${cellule("ReCell", p("ReTxtCBold", "Critère"))}${cellule("ReCell", p("ReTxtCBold", "Matériel actuel"))}${cellule("ReCell", p("ReTxtCBold", "Nouveau matériel"))}
    </table:table-row></table:table-header-rows>
    ${re.comparatif.lignes
      .map(
        (l) =>
          `<table:table-row>${cellule("ReCell", p("ReTxtL", l.libelle))}${cellule(
            "ReCell",
            re.comparatif.sansMaterielActuel ? p("ReTxtCGris", "Sans objet") : niveau(l.actuel),
          )}${cellule("ReCell", niveau(l.nouveau))}</table:table-row>`,
      )
      .join("")}
  </table:table>`;

  // 10. Synthèse des notes
  const syntheseXml = `<table:table table:name="ReSynthese" table:style-name="ReTblSynth">
    <table:table-column table:style-name="ReColSynthL"/><table:table-column table:style-name="ReColSynthR"/>
    <table:table-header-rows><table:table-row>${cellule("ReCell", p("ReTxtCBold", "Critère"))}${cellule("ReCell", p("ReTxtCBold", "Note /10"))}</table:table-row></table:table-header-rows>
    ${re.synthese.lignes
      .map((l) => `<table:table-row>${cellule("ReCell", p("ReTxtL", l.libelle))}${cellule("ReCell", p("ReTxtC", note(l.note, 10)))}</table:table-row>`)
      .join("")}
  </table:table>
  <text:p text:style-name="PeBody"/>
  <table:table table:name="ReNoteFinale" table:style-name="ReTblSynth">
    <table:table-column table:style-name="ReColSynthL"/><table:table-column table:style-name="ReColSynthR"/>
    <table:table-row>${cellule("ReCell", p("ReTxtLBold", "Note finale"))}${cellule("ReCell", p("ReTxtCBold", note(re.synthese.noteFinale, 10)))}</table:table-row>
  </table:table>`;

  // 11. Décision : les trois pastilles du gabarit, la décision retenue en gras
  const decisionsXml = (Object.keys(cRe.decisions) as (keyof typeof cRe.decisions)[])
    .map((cle, i) => {
      const d = cRe.decisions[cle];
      const actif = re.decision === cle;
      const libelle = `${d.libelle}${cle !== "FAVORABLE" ? " :" : ""}`;
      const ligne = `<text:p text:style-name="ReDecision"><text:span text:style-name="${actif ? `ReDec${i}` : "ReDecInactif"}">●</text:span>  <text:span text:style-name="${actif ? "ReGras" : "ReInactif"}">${xmlEscape(libelle)}</text:span></text:p>`;
      const justification = actif
        ? re.justification
          ? p("ReDecisionTexte", re.justification)
          : cle !== "FAVORABLE"
            ? p("ReDecisionAide", aides.decision)
            : ""
        : "";
      return ligne + justification;
    })
    .join("");

  const corpsXml = `
      <text:h text:style-name="Heading1Break" text:outline-level="1">1. ${xmlEscape(sec.destinataires)}</text:h>
      ${p("PeBody", "Diffusion externe :")}
      ${puces(re.destinatairesExternes, "A REMPLIR")}
      ${p("PeBody", "Diffusion interne :")}
      ${puces(re.destinatairesInternes, "A REMPLIR")}
      <text:h text:style-name="Heading_20_1" text:outline-level="1">2. ${xmlEscape(sec.references)}</text:h>
      ${re.referencesDoc.length > 0 ? re.referencesDoc.map((r, i) => p("PeBody", `[${i + 1}] ${r}`)).join("") : p("PeBody", "—")}
      <text:h text:style-name="Heading_20_1" text:outline-level="1">3. ${xmlEscape(sec.abreviations)}</text:h>
      <table:table table:name="ReAbreviations" table:style-name="ReTblAbrev">
        <table:table-column table:style-name="ReColAbrevL"/><table:table-column table:style-name="ReColAbrevR"/>
        <table:table-header-rows><table:table-row>${cellule("ReCell", p("ReTxtCBold", "Sigle"))}${cellule("ReCell", p("ReTxtCBold", "Signification"))}</table:table-row></table:table-header-rows>
        ${(re.abreviations.length > 0 ? re.abreviations : [{ sigle: "", signification: "" }])
          .map((a) => `<table:table-row>${cellule("ReCell", p("ReTxtCBold", a.sigle))}${cellule("ReCell", p("ReTxtL", a.signification))}</table:table-row>`)
          .join("")}
      </table:table>
      <text:h text:style-name="Heading_20_1" text:outline-level="1">4. ${xmlEscape(sec.contexte)}</text:h>
      ${texteOuAide(re.contexteGeneral, aides.contexteGeneral)}
      <text:h text:style-name="Heading_20_1" text:outline-level="1">5. ${xmlEscape(sec.description)}</text:h>
      ${texteOuAide(re.descriptionMateriel, aides.descriptionMateriel)}

      <text:h text:style-name="Heading1Break" text:outline-level="1">6. ${xmlEscape(sec.resultats)}</text:h>
      ${texteOuAide(re.introductionResultats, aides.resultats)}
      ${legendeXml}
      ${resultatsXml}

      <text:h text:style-name="Heading1Break" text:outline-level="1">7. ${xmlEscape(sec.fournisseur)}</text:h>
      ${texteOuAide(re.texteFournisseur, aides.fournisseur)}
      ${fournisseurXml}
      <text:h text:style-name="Heading_20_1" text:outline-level="1">8. ${xmlEscape(sec.marche)}</text:h>
      ${texteOuAide(re.comparatifMarche, aides.comparatifMarche)}
      <text:h text:style-name="Heading_20_1" text:outline-level="1">9. ${xmlEscape(sec.comparatif)}</text:h>
      ${p(
        "PeBody",
        re.comparatif.sansMaterielActuel
          ? "Aucun matériel équivalent n’est actuellement en dotation."
          : `${aides.comparatif}${re.comparatif.materielActuel ? ` Matériel actuel : ${re.comparatif.materielActuel}.` : ""}`,
      )}
      ${comparatifXml}

      <text:h text:style-name="Heading1Break" text:outline-level="1">10. ${xmlEscape(sec.synthese)}</text:h>
      ${p("ReAide", aides.synthese)}
      ${syntheseXml}
      <text:h text:style-name="Heading_20_1" text:outline-level="1">11. ${xmlEscape(sec.conclusion)}</text:h>
      <text:p text:style-name="ReConclTitre">•  <text:span text:style-name="ReBadgeVert">Points forts :</text:span></text:p>
      ${re.pointsForts.length > 0 ? puces(re.pointsForts, "") : p("ReAide", aides.pointsForts)}
      <text:p text:style-name="ReConclTitre">•  <text:span text:style-name="ReBadgeRouge">Limites :</text:span></text:p>
      ${re.limites.length > 0 ? puces(re.limites, "") : p("ReAide", aides.limites)}
      <text:p text:style-name="ReConclTitre">•  <text:span text:style-name="ReGras">Préconisations :</text:span></text:p>
      ${texteOuAide(re.preconisations, aides.preconisations)}
      <text:p text:style-name="ReConclTitre">•  <text:span text:style-name="ReGras">Décision :</text:span></text:p>
      ${decisionsXml}

      <text:h text:style-name="Heading1Break" text:outline-level="1">12. ${xmlEscape(sec.annexes)}</text:h>
      ${re.annexesTexte ? paras(re.annexesTexte, "PeBody") : ""}`;

  const bordure = "0.5pt solid #000000";
  const stylesXml = `
    <style:style style:name="ReH2" style:family="paragraph" style:parent-style-name="Standard">
      <style:paragraph-properties fo:margin-left="0.6cm" fo:margin-top="0.35cm" fo:margin-bottom="0.2cm" fo:keep-with-next="always"/>
      <style:text-properties fo:font-size="12pt" fo:font-style="italic" fo:color="${CONFIG_ORGANISATION.pe.couleurs.bandeau}"/>
    </style:style>
    <style:style style:name="ReAide" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.2cm" fo:text-align="justify"/><style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#b2b2b2"/></style:style>
    <style:style style:name="ReBullet" style:family="paragraph"><style:paragraph-properties fo:margin-left="1.2cm" fo:margin-bottom="0.08cm"/><style:text-properties fo:font-size="10.5pt"/></style:style>
    <style:style style:name="ReConclTitre" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.3cm" fo:margin-top="0.3cm" fo:margin-bottom="0.12cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="10.5pt"/></style:style>
    <style:style style:name="ReDecision" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.3cm" fo:margin-top="0.15cm" fo:margin-bottom="0.05cm"/><style:text-properties fo:font-size="10.5pt"/></style:style>
    <style:style style:name="ReDecisionTexte" style:family="paragraph"><style:paragraph-properties fo:margin-left="1cm" fo:margin-bottom="0.1cm"/><style:text-properties fo:font-size="10pt"/></style:style>
    <style:style style:name="ReDecisionAide" style:family="paragraph"><style:paragraph-properties fo:margin-left="1cm" fo:margin-bottom="0.1cm"/><style:text-properties fo:font-size="10pt" fo:font-style="italic" fo:color="#b2b2b2"/></style:style>
    <style:style style:name="ReTxtL" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt"/></style:style>
    <style:style style:name="ReTxtLBold" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="ReTxtC" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt"/></style:style>
    <style:style style:name="ReTxtCBold" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="ReTxtCGris" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt" fo:color="#808080"/></style:style>
    <style:style style:name="ReTxtBlanc" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/><style:text-properties fo:font-size="10pt" fo:color="#ffffff"/></style:style>
    <style:style style:name="ReTxtLPetit" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/><style:text-properties fo:font-size="9pt"/></style:style>
    <style:style style:name="ReLegende" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.2cm"/><style:text-properties fo:font-size="9pt" fo:color="#475569"/></style:style>
    ${paletteCom
      .map(
        (c, i) =>
          `<style:style style:name="ReCom${i}" style:family="text"><style:text-properties fo:color="${c}"/></style:style><style:style style:name="ReCom${i}G" style:family="text"><style:text-properties fo:color="${c}" fo:font-weight="bold"/></style:style>`,
      )
      .join("")}
    <style:style style:name="ReGras" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
    <style:style style:name="ReInactif" style:family="text"><style:text-properties fo:color="#9ca3af"/></style:style>
    <style:style style:name="ReDecInactif" style:family="text"><style:text-properties fo:font-size="14pt" fo:color="#d1d5db"/></style:style>
    ${(Object.values(cRe.decisions) as { couleur: string }[])
      .map((d, i) => `<style:style style:name="ReDec${i}" style:family="text"><style:text-properties fo:font-size="14pt" fo:color="${d.couleur}"/></style:style>`)
      .join("")}
    ${echelle
      .map((e, i) => `<style:style style:name="ReNiv${i}" style:family="text"><style:text-properties fo:font-weight="bold" fo:color="${e.couleur}"/></style:style>`)
      .join("")}
    <style:style style:name="ReBadgeVert" style:family="text"><style:text-properties fo:font-weight="bold" fo:color="#ffffff" fo:background-color="${cRe.decisions.FAVORABLE.couleur}"/></style:style>
    <style:style style:name="ReBadgeRouge" style:family="text"><style:text-properties fo:font-weight="bold" fo:color="#ffffff" fo:background-color="${cRe.decisions.DEFAVORABLE.couleur}"/></style:style>
    <style:style style:name="ReTbl" style:family="table"><style:table-properties style:width="17cm" table:align="margins" fo:margin-top="0.15cm" fo:margin-bottom="0.3cm"/></style:style>
    <style:style style:name="ReTblFourn" style:family="table"><style:table-properties style:width="12.5cm" table:align="center" fo:margin-top="0.25cm" fo:margin-bottom="0.3cm"/></style:style>
    <style:style style:name="ReTblSynth" style:family="table"><style:table-properties style:width="7.5cm" table:align="left" fo:margin-top="0.15cm"/></style:style>
    <style:style style:name="ReTblAbrev" style:family="table"><style:table-properties style:width="15cm" table:align="center"/></style:style>
    <style:style style:name="ReColCrit" style:family="table-column"><style:table-column-properties style:column-width="3.7cm"/></style:style>
    <style:style style:name="ReColNote" style:family="table-column"><style:table-column-properties style:column-width="2cm"/></style:style>
    <style:style style:name="ReColCom" style:family="table-column"><style:table-column-properties style:column-width="11.3cm"/></style:style>
    <style:style style:name="ReColTiers" style:family="table-column"><style:table-column-properties style:column-width="5.66cm"/></style:style>
    <style:style style:name="ReColFournL" style:family="table-column"><style:table-column-properties style:column-width="3.5cm"/></style:style>
    <style:style style:name="ReColFournR" style:family="table-column"><style:table-column-properties style:column-width="9cm"/></style:style>
    <style:style style:name="ReColSynthL" style:family="table-column"><style:table-column-properties style:column-width="4.6cm"/></style:style>
    <style:style style:name="ReColSynthR" style:family="table-column"><style:table-column-properties style:column-width="2.9cm"/></style:style>
    <style:style style:name="ReColAbrevL" style:family="table-column"><style:table-column-properties style:column-width="5cm"/></style:style>
    <style:style style:name="ReColAbrevR" style:family="table-column"><style:table-column-properties style:column-width="10cm"/></style:style>
    <style:style style:name="ReCell" style:family="table-cell"><style:table-cell-properties fo:padding="0.08cm" fo:border="${bordure}" style:vertical-align="middle"/></style:style>
    <style:style style:name="ReCellBleu" style:family="table-cell"><style:table-cell-properties fo:padding="0.06cm" fo:background-color="#2a6099" fo:border="${bordure}" style:vertical-align="middle"/></style:style>
    <style:style style:name="ReCellNue" style:family="table-cell"><style:table-cell-properties fo:padding="0.04cm" fo:border="none"/></style:style>`;

  return construireOdtEvaluation(doc, {
    titreDocument: cRe.titre,
    titreMeta: `${cRe.titre} — ${re.nomProduit}`,
    auteur: re.auteur,
    numeroDocument: re.numeroDocument,
    titreEvaluation: re.titreEvaluation,
    evolutions: re.evolutions,
    nomProduit: re.nomProduit,
    photos: re.photos,
    metaRows: [
      ["Fabricant", re.fabricant, "Nom du fabricant"],
      ["Références", re.referencesProduit, "Référence fabricant"],
      ["Version testée", re.versionTestee, "Version précise du produit"],
      ["Date des essais", re.dateEssais, "jj / mm / aaaa"],
      ["Testeurs", re.testeurs, "Noms des PAX ayant réalisé les tests"],
      ["Numéro de rapport", re.numeroDocument, "AAAAMMJJ_RE_NOM"],
    ],
    sommaire: [
      { titre: `1. ${sec.destinataires}`, page: 5 },
      { titre: `2. ${sec.references}`, page: 5 },
      { titre: `3. ${sec.abreviations}`, page: 5 },
      { titre: `4. ${sec.contexte}`, page: 5 },
      { titre: `5. ${sec.description}`, page: 5 },
      { titre: `6. ${sec.resultats}`, page: 6 },
      ...re.categories.map((c, i) => ({ titre: `6.${i + 1}. ${c.titre}`, page: 6, niveau: 2 as const })),
      { titre: `7. ${sec.fournisseur}`, page: 7 },
      { titre: `8. ${sec.marche}`, page: 7 },
      { titre: `9. ${sec.comparatif}`, page: 7 },
      { titre: `10. ${sec.synthese}`, page: 8 },
      { titre: `11. ${sec.conclusion}`, page: 8 },
      { titre: `12. ${sec.annexes}`, page: 9 },
    ],
    corpsXml,
    stylesXml,
  });
}
