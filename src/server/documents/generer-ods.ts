import "server-only";
import { readFileSync } from "node:fs";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { DonneesDocumentSTB } from "@/lib/documents/types";
import { chargerImageConfig, resoudreCheminConfig } from "./assets";
import { construireZip, lireEntreesZip, xmlEscape, type EntreeZip } from "./zip-odf";

const cacheTemplatesOds = new Map<string, EntreeZip[]>();

function chargerTemplateStb(): EntreeZip[] {
  const chemin = resoudreCheminConfig(CONFIG_ORGANISATION.stb.gabaritOds);
  const deja = cacheTemplatesOds.get(chemin);
  if (deja) return deja;
  const brut = new Uint8Array(readFileSync(chemin));
  const entrees = lireEntreesZip(brut);
  cacheTemplatesOds.set(chemin, entrees);
  return entrees;
}

function construireValidationListe(
  nom: string,
  cellAddress: string,
  valeurs: readonly string[],
  triAscendant: boolean,
): string {
  const liste = valeurs.map((v) => `&quot;${xmlEscape(v.replaceAll('"', '""'))}&quot;`).join(";");
  const ordre = triAscendant ? "sort-ascending" : "unsorted";
  return `<table:content-validation table:name="${nom}" table:condition="of:cell-content-is-in-list(${liste})" table:allow-empty-cell="false" table:display-list="${ordre}" table:base-cell-address="${cellAddress}"><table:error-message table:message-type="stop" table:display="true"/></table:content-validation>`;
}

function p(texte: string): string {
  return `<text:p><text:span text:style-name="T1">${xmlEscape(texte)}</text:span></text:p>`;
}

function lignesBlocPuces(contenu: string): string[] {
  const propre = contenu.replaceAll("\r\n", "\n").trim();
  if (!propre) return ["-"];
  return propre
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (l.startsWith("-") || l.startsWith("•") ? l : `- ${l}`));
}

function construireBlocDeveloppement(prefixe: string, valeur: string): string[] {
  const propre = valeur.replaceAll("\r\n", "\n").trim();
  if (!propre) return [`${prefixe} : `];
  const lignes = propre
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lignes.length === 1) return [`${prefixe} : ${lignes[0]}`];
  return [`${prefixe} : ${lignes[0]}`, ...lignes.slice(1).map((l) => `  ${l}`)];
}

function remplacerUnique(xml: string, cible: string, remplacement: string, contexte: string): string {
  if (!xml.includes(cible)) {
    throw new Error(`Gabarit STB ODS incompatible : motif introuvable (${contexte}).`);
  }
  return xml.replace(cible, remplacement);
}

/**
 * Génère un tableur LibreOffice Calc (.ods) basé sur le gabarit officiel configuré
 * dans CONFIG_ORGANISATION, en y injectant les menus déroulants, la mention et le filigrane actifs.
 */
export function genererStbOds(stb: DonneesDocumentSTB, celluleId?: string): Uint8Array {
  const cfg = obtenirConfigCellule(celluleId);
  const entrees = chargerTemplateStb();
  const entreeContent = entrees.find((e) => e.name === "content.xml");
  if (!entreeContent) {
    throw new Error("Gabarit STB ODS invalide : content.xml introuvable.");
  }

  let xml = Buffer.from(entreeContent.data).toString("utf-8");

  // Listes déroulantes dynamiques (Délai, Division, Priorité, Spécialité) issues de CONFIG_ORGANISATION
  const blocValidations = [
    "<table:content-validations>",
    construireValidationListe("val1", "Feuille1.A4", CONFIG_ORGANISATION.stb.delais, true),
    construireValidationListe("val2", "Feuille1.A6", CONFIG_ORGANISATION.stb.divisions, true),
    construireValidationListe(
      "val3",
      "Feuille1.B4",
      CONFIG_ORGANISATION.stb.priorites.map((pr) => pr.code),
      false,
    ),
    construireValidationListe("val4", "Feuille1.B6", [...CONFIG_ORGANISATION.stb.specialites, ""], true),
    "</table:content-validations>",
  ].join("");
  xml = xml.replace(/<table:content-validations>[\s\S]*?<\/table:content-validations>/, blocValidations);

  // Ligne 2 : NOM DU PROJET + Date d'émission
  xml = remplacerUnique(
    xml,
    "<text:p>NOM DU PROJET</text:p>",
    `<text:p>${xmlEscape(stb.nomProjet.trim() || "NOM DU PROJET")}</text:p>`,
    "NOM DU PROJET",
  );
  xml = remplacerUnique(
    xml,
    "<text:p>Date d’émission\u00a0: jj/mm/aaaa</text:p>",
    `<text:p>Date d’émission\u00a0: ${xmlEscape(stb.dateEmission.trim() || "jj/mm/aaaa")}</text:p>`,
    "Date d'émission",
  );

  // Ligne 4 : Délai | Priorité | Budget
  xml = remplacerUnique(
    xml,
    '<table:table-cell table:style-name="ce7" table:content-validation-name="val1" office:value-type="string" calcext:value-type="string"><text:p>&lt; 18 mois</text:p></table:table-cell>',
    `<table:table-cell table:style-name="ce7" table:content-validation-name="val1" office:value-type="string" calcext:value-type="string"><text:p>${xmlEscape(stb.delai || CONFIG_ORGANISATION.stb.delaiParDefaut)}</text:p></table:table-cell>`,
    "Délai",
  );
  xml = remplacerUnique(
    xml,
    '<table:table-cell table:style-name="ce7" table:content-validation-name="val3" office:value-type="string" calcext:value-type="string"><text:p>P1</text:p></table:table-cell>',
    `<table:table-cell table:style-name="ce7" table:content-validation-name="val3" office:value-type="string" calcext:value-type="string"><text:p>${xmlEscape(stb.priorite || CONFIG_ORGANISATION.stb.prioriteParDefaut)}</text:p></table:table-cell>`,
    "Priorité",
  );
  const budgetTrim = stb.budget.trim();
  if (budgetTrim) {
    xml = remplacerUnique(
      xml,
      '<table:table-cell table:style-name="ce15"/>',
      `<table:table-cell table:style-name="ce15" office:value-type="string" calcext:value-type="string"><text:p>${xmlEscape(budgetTrim)}</text:p></table:table-cell>`,
      "Budget",
    );
  }

  // Ligne 6 : Division | Spécialité | POC
  xml = remplacerUnique(
    xml,
    '<table:table-cell table:style-name="ce7" table:content-validation-name="val2" office:value-type="string" calcext:value-type="string"><text:p>Administration</text:p></table:table-cell>',
    `<table:table-cell table:style-name="ce7" table:content-validation-name="val2" office:value-type="string" calcext:value-type="string"><text:p>${xmlEscape(stb.division.trim())}</text:p></table:table-cell>`,
    "Division",
  );
  xml = remplacerUnique(
    xml,
    '<table:table-cell table:style-name="ce7" table:content-validation-name="val4" office:value-type="string" calcext:value-type="string"><text:p>Pains au raison</text:p></table:table-cell>',
    `<table:table-cell table:style-name="ce7" table:content-validation-name="val4" office:value-type="string" calcext:value-type="string"><text:p>${xmlEscape(stb.specialite.trim())}</text:p></table:table-cell>`,
    "Spécialité",
  );
  xml = remplacerUnique(
    xml,
    '<table:table-cell table:style-name="ce7" office:value-type="string" calcext:value-type="string"><text:p>PCT</text:p></table:table-cell>',
    `<table:table-cell table:style-name="ce7" office:value-type="string" calcext:value-type="string"><text:p>${xmlEscape(stb.poc.trim())}</text:p></table:table-cell>`,
    "POC",
  );

  // Ligne 7 : Zone corps (CAS USAGE / CONTRAINTES / DEVELOPPEMENT / DIVERS)
  const cellBodyPrefix =
    '<table:table-cell table:style-name="ce9" office:value-type="string" calcext:value-type="string" table:number-columns-spanned="3" table:number-rows-spanned="45">';
  const startIdx = xml.indexOf(cellBodyPrefix);
  if (startIdx < 0) {
    throw new Error("Gabarit STB ODS incompatible : cellule principale introuvable.");
  }
  const endIdx = xml.indexOf("</table:table-cell>", startIdx);
  if (endIdx < 0) {
    throw new Error("Gabarit STB ODS incompatible : fermeture cellule principale introuvable.");
  }

  const paragraphesCorps = [
    p("CAS USAGE :"),
    ...lignesBlocPuces(stb.casUsage).map(p),
    "<text:p/>",
    "<text:p/>",
    p("CONTRAINTES :"),
    ...lignesBlocPuces(stb.contraintes).map(p),
    "<text:p/>",
    "<text:p/>",
    p("DEVELOPPEMENT :"),
    ...construireBlocDeveloppement("P1", stb.developpementP1).map(p),
    "<text:p/>",
    ...construireBlocDeveloppement("P2", stb.developpementP2).map(p),
    "<text:p/>",
    ...construireBlocDeveloppement("P3", stb.developpementP3).map(p),
    "<text:p/>",
    p("DIVERS :"),
    ...lignesBlocPuces(stb.divers).map(p),
  ].join("");

  xml = `${xml.slice(0, startIdx + cellBodyPrefix.length)}${paragraphesCorps}${xml.slice(endIdx)}`;

  const origImagePath = "Pictures/1000000100000800000008001C471E31.png";
  const filigrane = chargerImageConfig(cfg.images.stbFiligraneWeb);
  const newImagePath = filigrane
    ? `Pictures/1000000100000800000008001C471E31.${filigrane.ext}`
    : origImagePath;

  if (filigrane && newImagePath !== origImagePath) {
    xml = xml.replaceAll(origImagePath, newImagePath).replaceAll('draw:mime-type="image/png"', `draw:mime-type="${filigrane.mime}"`);
  }

  const nouvellesEntrees: EntreeZip[] = entrees.map((e) => {
    if (e.name === "content.xml") {
      return { name: e.name, data: Buffer.from(xml, "utf-8"), compress: true };
    }
    if (e.name === "styles.xml") {
      const styles = Buffer.from(e.data)
        .toString("utf-8")
        .replaceAll("DIFFUSION RESTREINTE", xmlEscape(cfg.identite.mentionDiffusion));
      return { name: e.name, data: Buffer.from(styles, "utf-8"), compress: true };
    }
    if (filigrane && e.name === origImagePath) {
      return { name: newImagePath, data: filigrane.data, compress: false };
    }
    if (filigrane && newImagePath !== origImagePath && e.name === "META-INF/manifest.xml") {
      const manifest = Buffer.from(e.data)
        .toString("utf-8")
        .replaceAll(origImagePath, newImagePath)
        .replaceAll(
          `manifest:full-path="${newImagePath}" manifest:media-type="image/png"`,
          `manifest:full-path="${newImagePath}" manifest:media-type="${filigrane.mime}"`,
        );
      return { name: e.name, data: Buffer.from(manifest, "utf-8"), compress: true };
    }
    return { name: e.name, data: e.data, compress: e.name === "mimetype" ? false : e.compress };
  });

  // Exigence ODF : "mimetype" impérativement en première position et non compressée
  nouvellesEntrees.sort((a, b) => (a.name === "mimetype" ? -1 : b.name === "mimetype" ? 1 : 0));
  return construireZip(nouvellesEntrees);
}
