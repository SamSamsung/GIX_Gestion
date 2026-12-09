import { describe, expect, it } from "vitest";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import {
  calculerSyntheseFE,
  creerContenuRapportVide,
  creerEvaluationCelluleVide,
  type CategorieEvaluation,
  type CritereEvaluation,
  type DossierParcours,
  type ReponseTestSubjectif,
} from "@/domain";
import { resoudreFicheProduit } from "@/lib/documents/fiche-produit";
import { resoudreRapportEssai } from "@/lib/documents/rapport-evaluation";
import { creerFicheDescriptiveVide } from "@/domain";
import { obtenirParcoursProjet } from "@/server/services/parcours";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

const critere = (id: string, categorie: CategorieEvaluation): CritereEvaluation => ({
  id,
  categorie,
  intitule: `Critère ${id}`,
  methodologie: "",
  configuration: "",
  mesures: "",
  materielNecessaire: "",
});

const reponse = (
  participantId: string,
  trigramme: string,
  notes: Record<string, number>,
  observations: Record<string, string> = {},
): ReponseTestSubjectif => ({
  id: `rep_${participantId}`,
  projetId: "prj_test",
  participantId,
  trigramme,
  notes,
  observations,
  avisGeneral: "",
  pointsPositifs: "",
  pointsNegatifs: "",
  recommande: true,
  soumiseLe: "2026-01-01T00:00:00.000Z",
  creeLe: "2026-01-01T00:00:00.000Z",
  modifieLe: "2026-01-01T00:00:00.000Z",
});

async function parcoursDeBase(): Promise<DossierParcours> {
  const repos = reinitialiserDonnees();
  const session = await sessionDe(repos, "usr_suiv_data");
  return (await obtenirParcoursProjet(session, "prj_crm")).parcours;
}

/**
 * Jeu calculé à la main :
 *  c1 INSTALLATION  cellule 4 (les opérateurs, 1 et 1, sont ignorés)      → 4
 *  c2 INSTALLATION  opérateurs 5, 4, 4                                    → 13/3 = 4,333… → 4,33
 *  c3 ERGONOMIE     opérateurs 3, 4                                       → 3,5
 *  c4 ERGONOMIE     opérateurs 2 et 6 (hors échelle, ignorée)              → 2
 *  c5 PERFORMANCE   aucune note                                           → —
 *  c6 ROBUSTESSE    opérateurs 5, 5                                       → 5
 * Catégories : INSTALLATION (4 + 4,333…)/2 = 4,1667 → 4,17 ; ERGONOMIE (3,5 + 2)/2 = 2,75 ; ROBUSTESSE 5.
 * Synthèse /10 : 4,17×2 = 8,34 → 8,3 ; 2,75×2 = 5,5 ; 5×2 = 10 ; finale (8,3 + 5,5 + 10)/3 = 7,933 → 7,9.
 */
async function jeuManuel(redaction = creerContenuRapportVide()) {
  const base = await parcoursDeBase();
  const evaluationCellule = { ...creerEvaluationCelluleVide(), notes: { c1: 4 }, observations: { c1: "Installation guidée" } };
  const parcours: DossierParcours = {
    ...base,
    programmeEssai: {
      ...base.programmeEssai,
      criteres: [
        critere("c1", "INSTALLATION"),
        critere("c2", "INSTALLATION"),
        critere("c3", "ERGONOMIE"),
        critere("c4", "ERGONOMIE"),
        critere("c5", "PERFORMANCE"),
        critere("c6", "ROBUSTESSE"),
      ],
      evaluationCellule,
    },
    rapportEssai: { ...base.rapportEssai, redaction },
  };
  const reponses = [
    reponse("p_zed", "ZED", { c1: 1, c2: 5, c3: 3, c4: 2, c6: 5 }, { c2: "Rapide", c3: "Menus profonds" }),
    reponse("p_abc", "ABC", { c1: 1, c2: 4, c3: 4, c4: 6, c6: 5 }, { c2: "Notice claire" }),
    reponse("p_mno", "MNO", { c2: 4 }),
  ];
  const noms = new Map([
    ["p_zed", "Zoé Durand"],
    ["p_abc", "Alain Bernard"],
    ["p_mno", "Marc Noël"],
  ]);
  return { parcours, reponses, noms };
}

describe("Vérification des calculs FE → RE → FDP", () => {
  it("calcule les moyennes de la FE comme le classeur (valeurs exactes, un seul arrondi)", async () => {
    const { parcours, reponses, noms } = await jeuManuel();
    const fe = calculerSyntheseFE(parcours.programmeEssai, reponses, noms);
    const crit = (id: string) => fe.categories.flatMap((c) => c.criteres).find((c) => c.id === id)!;
    const cat = (id: CategorieEvaluation) => fe.categories.find((c) => c.categorie === id)!;

    expect(crit("c1").moyenne).toBe(4);
    expect(crit("c1").nbNotes).toBe(1);
    expect(crit("c2").moyenne).toBe(4.33);
    expect(crit("c2").nbNotes).toBe(3);
    expect(crit("c3").moyenne).toBe(3.5);
    expect(crit("c4").moyenne).toBe(2);
    expect(crit("c4").nbNotes).toBe(1);
    expect(crit("c5").moyenne).toBeNull();
    expect(crit("c6").moyenne).toBe(5);

    expect(cat("INSTALLATION").moyenne).toBe(4.17);
    expect(cat("ERGONOMIE").moyenne).toBe(2.75);
    expect(cat("PERFORMANCE").moyenne).toBeNull();
    expect(cat("ROBUSTESSE").moyenne).toBe(5);
    // (4,1667 + 2,75 + 5) / 3 = 3,9722 → 3,97
    expect(fe.moyenneGenerale).toBe(3.97);
  });

  it("reporte exactement ces valeurs dans les parties 6, 9, 10 et 11 du RE", async () => {
    const { parcours, reponses, noms } = await jeuManuel();
    const re = resoudreRapportEssai({ projetNom: "Test", projetCode: "T", parcours, reponses, nomsParticipants: noms });
    const crit = (id: string) => re.categories.flatMap((c) => c.criteres).find((c) => c.id === id)!;

    // 6 : notes et détail
    expect(crit("c1").notes.map((n) => [n.etiquette, n.note])).toEqual([["Cellule", 4]]);
    expect(crit("c2").notes.map((n) => [n.etiquette, n.note])).toEqual([
      ["ABC", 4],
      ["MNO", 4],
      ["ZED", 5],
    ]);
    expect(crit("c4").notes.map((n) => n.note)).toEqual([2]);
    expect(re.categories.map((c) => c.categorie)).toEqual(["INSTALLATION", "ERGONOMIE", "PERFORMANCE", "ROBUSTESSE"]);

    // 9 : niveaux suggérés (≥4,5 « ++ », ≥3,5 « + », ≥2,5 « = »)
    const niveau = (cle: string) => re.comparatif.lignes.find((l) => l.cle === cle)!.nouveau;
    expect(niveau("INSTALLATION")).toBe(1);
    expect(niveau("ERGONOMIE")).toBe(0);
    expect(niveau("PERFORMANCE")).toBeNull();
    expect(niveau("ROBUSTESSE")).toBe(2);
    expect(niveau("COUT")).toBeNull();

    // 10 : notes /10 et note finale sur les seules lignes renseignées
    const note = (cle: string) => re.synthese.lignes.find((l) => l.cle === cle)!.note;
    expect(note("INSTALLATION")).toBe(8.3);
    expect(note("ERGONOMIE")).toBe(5.5);
    expect(note("PERFORMANCE")).toBeNull();
    expect(note("ROBUSTESSE")).toBe(10);
    expect(note("GARANTIE_MCO")).toBeNull();
    expect(re.synthese.noteFinale).toBe(7.9);

    // 11 : points forts ≥ 4/5 (du meilleur au moins bon), limites ≤ 2,5/5
    expect(re.pointsForts).toEqual(["Critère c6 (5/5)", "Critère c2 (4,3/5)", "Critère c1 (4/5)"]);
    expect(re.limites).toEqual(["Critère c4 (2/5)"]);
  });

  it("arrondit la note finale au dixième sans erreur de virgule flottante", async () => {
    // 8,3 + 5,5 + 10 + 6 = 29,8 → 29,8/4 = 7,45 → 7,5 (et non 7,4 à cause de 29,799999…)
    const { parcours, reponses, noms } = await jeuManuel({ ...creerContenuRapportVide(), notesSynthese: { QUALITE_PRIX: 6 } });
    const re = resoudreRapportEssai({ projetNom: "Test", projetCode: "T", parcours, reponses, nomsParticipants: noms });
    expect(re.synthese.noteFinale).toBe(7.5);
  });

  it("reprend tous les commentaires avec une couleur par auteur et garde le résumé de la cellule", async () => {
    const { parcours, reponses, noms } = await jeuManuel({
      ...creerContenuRapportVide(),
      commentairesCriteres: { c2: "Installation rapide et bien documentée." },
    });
    const re = resoudreRapportEssai({ projetNom: "Test", projetCode: "T", parcours, reponses, nomsParticipants: noms });
    const c = CONFIG_ORGANISATION.re.couleursCommentaires;
    const crit = (id: string) => re.categories.flatMap((x) => x.criteres).find((x) => x.id === id)!;

    expect(crit("c1").commentaires).toEqual([
      { cle: "cellule", etiquette: "Cellule", auteur: "Cellule", texte: "Installation guidée", couleur: c.cellule },
    ]);
    // Couleurs attribuées par ordre alphabétique des trigrammes : ABC, MNO, ZED
    expect(crit("c2").commentaires.map((x) => [x.etiquette, x.texte, x.couleur])).toEqual([
      ["ABC", "Notice claire", c.operateurs[0]],
      ["ZED", "Rapide", c.operateurs[2]],
    ]);
    expect(crit("c3").commentaires[0]!.couleur).toBe(c.operateurs[2]);
    expect(crit("c2").resume).toBe("Installation rapide et bien documentée.");
    // MNO n'a rien commenté : absent de la légende
    expect(re.legendeCommentaires.map((l) => l.libelle)).toEqual(["Cellule", "ABC (Alain Bernard)", "ZED (Zoé Durand)"]);
  });

  it("recalcule indépendamment toutes les moyennes de chaque projet de démonstration", async () => {
    const repos = reinitialiserDonnees();
    const tous = await repos.parcours.lister();
    let verifies = 0;
    for (const parcours of tous) {
      const reponses = await repos.reponsesTestSubjectif.lister({ projetId: parcours.projetId });
      const fe = calculerSyntheseFE(parcours.programmeEssai, reponses);
      const cellule = parcours.programmeEssai.evaluationCellule?.notes ?? {};
      const valide = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;
      const moyenne = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
      const exactes = new Map<string, number | null>();
      for (const cr of parcours.programmeEssai.criteres ?? []) {
        const notes = valide(cellule[cr.id]) ? [cellule[cr.id]!] : reponses.map((r) => r.notes[cr.id]).filter(valide);
        exactes.set(cr.id, moyenne(notes));
        const calc = fe.categories.flatMap((c) => c.criteres).find((c) => c.id === cr.id)!;
        const attendu = exactes.get(cr.id) ?? null;
        expect(calc.moyenne === null ? null : calc.moyenne).toBe(attendu === null ? null : Math.round(attendu * 100) / 100);
        verifies++;
      }
      for (const cat of fe.categories) {
        const m = moyenne(cat.criteres.map((c) => exactes.get(c.id) ?? null).filter((x): x is number => x !== null));
        expect(cat.moyenne).toBe(m === null ? null : Math.round(m * 100) / 100);
        if (m !== null) {
          const re = resoudreRapportEssai({ projetNom: "x", projetCode: "x", parcours: { ...parcours, rapportEssai: { ...parcours.rapportEssai, redaction: undefined } }, reponses });
          const ligne = re.synthese.lignes.find((l) => l.cle === cat.categorie);
          expect(ligne?.note).toBe(Math.round(Math.round(m * 100) / 100 * 2 * 10 + 1e-9) / 10);
        }
      }
    }
    expect(verifies).toBeGreaterThan(5);
  });

  it("donne à la FDP le statut correspondant à la décision du RE dès que le RE est rédigé", async () => {
    const { parcours, reponses } = await jeuManuel();
    const repos = reinitialiserDonnees();
    const projet = (await repos.projets.trouverParId("prj_crm"))!;
    const statut = (p: DossierParcours) =>
      resoudreFicheProduit({ projet, parcours: p, reponses, celluleNom: "", programmeNom: "" }, creerFicheDescriptiveVide()).statut;
    const brouillon = { ...parcours.rapportEssai, finalise: false };
    const choisie = { ...creerContenuRapportVide(), decisionChoisie: true };
    // Valeur par défaut non choisie par la cellule : ni le RE ni la FDP n'affichent de décision.
    expect(statut({ ...parcours, rapportEssai: { ...brouillon, redaction: undefined } })).toBe("EN_EVALUATION");
    expect(statut({ ...parcours, rapportEssai: { ...brouillon, redaction: creerContenuRapportVide() } })).toBe("EN_EVALUATION");
    const reNonChoisi = resoudreRapportEssai({ projetNom: "x", projetCode: "x", parcours: { ...parcours, rapportEssai: { ...brouillon, redaction: creerContenuRapportVide() } }, reponses });
    expect(reNonChoisi.decision).toBeNull();
    // Décision cliquée dans le RE → même statut, même libellé et même couleur dans la FDP.
    const cas = [
      ["DEFAVORABLE", "NON_RECOMMANDE"],
      ["FAVORABLE_AVEC_RESERVES", "SOUS_CONDITIONS"],
      ["FAVORABLE", "VALIDE"],
    ] as const;
    for (const [decision, attendu] of cas) {
      expect(statut({ ...parcours, rapportEssai: { ...brouillon, recommandation: decision, redaction: choisie } })).toBe(attendu);
      expect(CONFIG_ORGANISATION.fdp.statuts[attendu]).toEqual(CONFIG_ORGANISATION.re.decisions[decision]);
    }
    // Un RE finalisé garde sa décision.
    expect(statut({ ...parcours, rapportEssai: { ...brouillon, finalise: true, recommandation: "FAVORABLE", redaction: undefined } })).toBe("VALIDE");
  });
});
