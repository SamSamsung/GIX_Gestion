import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { AvisRapportEssai, TypeDocumentGenere, creerContenuRapportVide, creerFicheDescriptiveVide } from "@/domain";
import { resoudreFicheProduit } from "@/lib/documents/fiche-produit";
import { resoudreRapportEssai } from "@/lib/documents/rapport-evaluation";
import { RegleMetierError } from "@/server/services/erreurs";
import { enregistrerRapportEssai, genererDocumentProjet, obtenirParcoursProjet } from "@/server/services/parcours";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

function contenuXml(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes);
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const method = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString("utf8");
    const start = off + 30 + nameLen + extraLen;
    const raw = buf.subarray(start, start + compSize);
    if (name === "content.xml") return (method === 8 ? inflateRawSync(raw) : raw).toString("utf8");
    off = start + compSize;
  }
  return "";
}

async function vueCrm() {
  const repos = reinitialiserDonnees();
  const session = await sessionDe(repos, "usr_suiv_data");
  const vue = await obtenirParcoursProjet(session, "prj_crm");
  const sources = {
    projetNom: vue.projet.nom,
    projetCode: vue.projet.code,
    parcours: vue.parcours,
    reponses: vue.reponsesSubjectives,
  };
  return { session, vue, sources };
}

describe("Rapport d'Évaluation (RE)", () => {
  it("remplit automatiquement les résultats (partie 6) et la synthèse (partie 10) depuis la FE", async () => {
    const { sources } = await vueCrm();
    const re = resoudreRapportEssai({ ...sources, parcours: { ...sources.parcours, rapportEssai: { ...sources.parcours.rapportEssai, redaction: undefined } } });
    expect(re.categories.length).toBeGreaterThan(0);
    const notees = re.categories.flatMap((c) => c.criteres).filter((c) => c.note !== null);
    expect(notees.length).toBeGreaterThan(0);
    const auto = re.synthese.lignes.filter((l) => l.auto && l.note !== null);
    expect(auto.length).toBeGreaterThan(0);
    for (const l of auto) expect(l.note).toBeLessThanOrEqual(10);
    expect(re.synthese.noteFinale).not.toBeNull();
    // Le niveau « nouveau » du comparatif est suggéré par les tests.
    expect(re.comparatif.lignes.some((l) => l.nouveauAuto !== null)).toBe(true);
  });

  it("applique les saisies de la cellule et les reporte dans la FDP", async () => {
    const { sources, vue } = await vueCrm();
    const redaction = {
      ...creerContenuRapportVide(),
      fournisseur: { ...creerContenuRapportVide().fournisseur, nom: "Fournisseur Test SAS", prixTTC: "12 345 € TTC" },
      comparatif: { ERGONOMIE: { actuel: -1 as const, nouveau: 2 as const } },
      notesSynthese: { QUALITE_PRIX: 7 },
      pointsForts: "Interface très claire",
      limites: "Export limité",
    };
    const parcours = { ...vue.parcours, rapportEssai: { ...vue.parcours.rapportEssai, redaction } };
    const re = resoudreRapportEssai({ ...sources, parcours });
    expect(re.fournisseur.find((f) => f.cle === "nom")?.valeur).toBe("Fournisseur Test SAS");
    const ergo = re.comparatif.lignes.find((l) => l.cle === "ERGONOMIE");
    expect(ergo?.actuel).toBe(-1);
    expect(ergo?.nouveau).toBe(2);
    expect(re.synthese.lignes.find((l) => l.cle === "QUALITE_PRIX")?.note).toBe(7);
    expect(re.pointsForts).toEqual(["Interface très claire"]);

    const fdp = resoudreFicheProduit(
      {
        projet: vue.projet,
        parcours,
        reponses: vue.reponsesSubjectives,
        celluleNom: vue.contexteDoc.celluleNom,
        programmeNom: vue.contexteDoc.programmeNom,
      },
      creerFicheDescriptiveVide(),
    );
    expect(JSON.stringify(fdp)).toContain("Fournisseur Test SAS");
    expect(JSON.stringify(fdp)).toContain("12 345 € TTC");
    expect(fdp.pointsForts).toContain("Interface très claire");
    expect(fdp.limites).toContain("Export limité");
  });

  it("enregistre la rédaction, exige une justification pour finaliser et génère l'ODT/PDF", async () => {
    const { session } = await vueCrm();
    await expect(
      enregistrerRapportEssai(session, "prj_crm", {
        conclusion: "court",
        recommandation: AvisRapportEssai.FAVORABLE,
        finaliser: true,
      }),
    ).rejects.toThrow(RegleMetierError);

    await enregistrerRapportEssai(session, "prj_crm", {
      conclusion: "Le matériel répond aux besoins exprimés par les opérateurs.",
      recommandation: AvisRapportEssai.FAVORABLE_AVEC_RESERVES,
      finaliser: false,
      redaction: { ...creerContenuRapportVide(), decisionChoisie: true, preconisations: "Prévoir une formation d'une demi-journée." },
    });
    await expect(
      enregistrerRapportEssai(session, "prj_crm", {
        conclusion: "Le matériel répond aux besoins exprimés par les opérateurs.",
        recommandation: AvisRapportEssai.FAVORABLE,
        finaliser: true,
        redaction: creerContenuRapportVide(),
      }),
    ).rejects.toThrow(/Choisissez une décision/);
    const vue = await obtenirParcoursProjet(session, "prj_crm");
    expect(vue.parcours.rapportEssai.redaction?.preconisations).toBe("Prévoir une formation d'une demi-journée.");

    const odt = await genererDocumentProjet(session, "prj_crm", TypeDocumentGenere.RAPPORT_ESSAI, "odt");
    const xml = contenuXml(odt.bytes);
    expect(xml).toContain("RAPPORT D’ÉVALUATION");
    expect(xml).toContain("Prévoir une formation");
    expect(xml).toContain("Validé sous conditions");

    const pdf = await genererDocumentProjet(session, "prj_crm", TypeDocumentGenere.RAPPORT_ESSAI, "pdf");
    expect(Buffer.from(pdf.bytes.subarray(0, 5)).toString("utf8")).toBe("%PDF-");
  });
});
