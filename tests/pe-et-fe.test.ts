import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { TypeDocumentGenere, calculerSyntheseFE, creerFicheDescriptiveVide } from "@/domain";
import { resoudreFicheProduit } from "@/lib/documents/fiche-produit";
import { AccesRefuseError } from "@/server/access/session";
import { RegleMetierError } from "@/server/services/erreurs";
import {
  enregistrerEvaluationCellule,
  enregistrerProgrammeEssai,
  genererDocumentProjet,
  listerCampagnesSubjectivesPourParticipant,
  listerTestsCellule,
  obtenirCampagneSubjective,
  obtenirEvaluationCellule,
  obtenirParcoursProjet,
  ouvrirCampagneTestsSubjectifs,
  soumettreReponseTestSubjectif,
} from "@/server/services/parcours";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

function chargerImageTestDataUrl(): string {
  const bytes = readFileSync(resolve(process.cwd(), "public/images/pe-couverture.jpg"));
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

/** Décompresse et indexe toutes les entrées d'une archive ZIP (.odt / .ods). */
function lireArchiveZip(bytes: Uint8Array): Map<string, Buffer> {
  const buf = Buffer.from(bytes);
  const res = new Map<string, Buffer>();
  let off = 0;
  while (off + 30 <= buf.length) {
    if (buf.readUInt32LE(off) !== 0x04034b50) break;
    const method = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString("utf8");
    const dataStart = off + 30 + nameLen + extraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    res.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    off = dataStart + compSize;
  }
  return res;
}

describe("Programme d'Évaluation (PE) & Fiche d'Évaluation (FE)", () => {
  it("enregistre un PE avec photos multiples + 4 catégories et remplit automatiquement la FDP", async () => {
    const repos = reinitialiserDonnees();
    const mbrInfra = await sessionDe(repos, "usr_mbr_infra");
    const photoUrl = chargerImageTestDataUrl();

    await enregistrerProgrammeEssai(mbrInfra, "prj_cloud", {
      auteur: "Inès Fontaine",
      numeroDocument: "099/26/INF/D-001",
      titreEvaluation: "Évaluation complète Infrastructure Cloud",
      nomProduit: "HyperNode GIX v5",
      fabricant: "CloudCore France",
      referencesProduit: "HN-500-PRO",
      versionTestee: "5.2.0",
      dateEssais: "10/12/2026",
      testeurs: "Inès Fontaine · Opérateurs",
      descriptionMateriel: "Châssis 2U bi-alimentation avec double port 25 GbE.",
      contraintesChronologiques: "Livraison châssis requise 48 h avant la bascule.",
      photos: [
        { id: "ph_1", nom: "face.jpg", dataUrl: photoUrl, legende: "Vue avant", principale: false },
        { id: "ph_2", nom: "principale.jpg", dataUrl: photoUrl, legende: "Produit complet", principale: true },
      ],
      criteres: [
        { id: "c_inst", categorie: "INSTALLATION", intitule: "Mise en rack et câblage" },
        { id: "c_ergo", categorie: "ERGONOMIE", intitule: "Lisibilité des voyants et console" },
        { id: "c_perf", categorie: "PERFORMANCE", intitule: "Débit de réplication" },
        { id: "c_robu", categorie: "ROBUSTESSE", intitule: "Résistance aux coupures électriques" },
      ],
    });

    const vue = await obtenirParcoursProjet(mbrInfra, "prj_cloud");
    expect(vue.parcours.programmeEssai.photos).toHaveLength(2);
    expect(vue.parcours.programmeEssai.criteres).toHaveLength(4);

    const fdp = resoudreFicheProduit(
      {
        projet: vue.projet,
        parcours: vue.parcours,
        reponses: vue.reponsesSubjectives,
        celluleNom: vue.contexteDoc.celluleNom,
        programmeNom: vue.contexteDoc.programmeNom,
      },
      vue.parcours.ficheDescriptive ?? creerFicheDescriptiveVide(),
    );
    expect(fdp.photoDataUrl).toBe(photoUrl);
    expect(fdp.identification.nomMateriel).toBe("HyperNode GIX v5");
    expect(fdp.fabricant.nom).toBe("CloudCore France");
    expect(fdp.identification.reference).toBe("HN-500-PRO");
    expect(fdp.identification.version).toBe("5.2.0");
    expect(fdp.conditionsEmploi).toContain("Livraison châssis requise 48 h avant la bascule.");
  });

  it("retire aux opérateurs les critères notés par la cellule puis les réouvre si décochés", async () => {
    const repos = reinitialiserDonnees();
    const mbrInfra = await sessionDe(repos, "usr_mbr_infra");
    const op1 = await sessionDe(repos, "usr_porteur_op1");

    // 1. La cellule note INSTALLATION (4) et PERFORMANCE (5), laissant ERGONOMIE et ROBUSTESSE aux opérateurs
    await enregistrerEvaluationCellule(mbrInfra, "prj_cloud", {
      trigramme: "IFO",
      notes: {
        crit_clo_inst_1: 4,
        crit_clo_perf_1: 5,
      },
      observations: {
        crit_clo_inst_1: "Installation réalisée en 30 min.",
      },
      remarquesParCategorie: {
        PERFORMANCE: "Bascule mesurée à 9 minutes.",
      },
    });
    await ouvrirCampagneTestsSubjectifs(mbrInfra, "prj_cloud");

    // 2. Côté opérateur, les 2 critères notés par la cellule passent en lecture seule
    const campOp = await obtenirCampagneSubjective(op1, "prj_cloud");
    expect(campOp.criteresCellule.map((c) => c.id)).toEqual(["crit_clo_inst_1", "crit_clo_perf_1"]);
    expect(campOp.criteresOperateur.map((c) => c.id)).toEqual(["crit_clo_ergo_1", "crit_clo_robu_1"]);

    // Soumission incomplète refusée si un critère opérateur manque
    await expect(
      soumettreReponseTestSubjectif(op1, "prj_cloud", {
        notes: { crit_clo_ergo_1: 5 },
        avisGeneral: "Incomplet",
        pointsPositifs: "",
        pointsNegatifs: "",
        recommande: true,
      }),
    ).rejects.toThrow(RegleMetierError);

    // Soumission valide : même si l'opérateur tente d'injecter crit_clo_inst_1, c'est ignoré
    await soumettreReponseTestSubjectif(op1, "prj_cloud", {
      trigramme: "AME",
      notes: {
        crit_clo_inst_1: 1,
        crit_clo_ergo_1: 4,
        crit_clo_robu_1: 5,
      },
      observations: { crit_clo_ergo_1: "Console très intuitive." },
      remarquesParCategorie: { ROBUSTESSE: "Aucune perte sur bascule." },
      avisGeneral: "Très satisfaisant.",
      pointsPositifs: "Fiabilité",
      pointsNegatifs: "Ras",
      recommande: true,
    });

    const vue = await obtenirParcoursProjet(mbrInfra, "prj_cloud");
    const synthese = calculerSyntheseFE(vue.parcours.programmeEssai, vue.reponsesSubjectives);
    expect(synthese.pyramide.ergonomie).toBe(4);
    expect(synthese.pyramide.performance).toBe(5);
    expect(synthese.pyramide.robustesse).toBe(5);
    expect(synthese.moyenneGenerale).toBe(4.5);

    const fdp = resoudreFicheProduit(
      {
        projet: vue.projet,
        parcours: vue.parcours,
        reponses: vue.reponsesSubjectives,
        celluleNom: vue.contexteDoc.celluleNom,
        programmeNom: vue.contexteDoc.programmeNom,
      },
      vue.parcours.ficheDescriptive ?? creerFicheDescriptiveVide(),
    );
    expect(fdp.evaluations.find((e) => e.critere === "ERGONOMIE")?.note).toBe(4);
    expect(fdp.evaluations.find((e) => e.critere === "ROBUSTESSE")?.note).toBe(5);
    expect(fdp.evaluations.find((e) => e.critere === "PERFORMANCES")?.note).toBe(5);

    // 3. Si la cellule efface sa note sur crit_clo_perf_1 (null), le critère redevient à évaluer par les opérateurs
    await enregistrerEvaluationCellule(mbrInfra, "prj_cloud", {
      trigramme: "IFO",
      notes: {
        crit_clo_inst_1: 4,
        crit_clo_perf_1: null,
      },
    });
    const campOpApres = await obtenirCampagneSubjective(op1, "prj_cloud");
    expect(campOpApres.criteresCellule.map((c) => c.id)).toEqual(["crit_clo_inst_1"]);
    expect(campOpApres.criteresOperateur.map((c) => c.id)).toEqual([
      "crit_clo_ergo_1",
      "crit_clo_perf_1",
      "crit_clo_robu_1",
    ]);
  });

  it("génère le PE (.odt/.pdf) avec photos et la FE (.ods/.pdf) sans colonne ITEM ni bloc BILAN avec pyramide", async () => {
    const repos = reinitialiserDonnees();
    const mbrDev = await sessionDe(repos, "usr_mbr_dev1");
    const photoUrl = chargerImageTestDataUrl();

    const vue = await obtenirParcoursProjet(mbrDev, "prj_portail");
    await enregistrerProgrammeEssai(mbrDev, "prj_portail", {
      ...vue.parcours.programmeEssai,
      photos: [{ id: "ph_por_1", nom: "portail.jpg", dataUrl: photoUrl, legende: "Accueil portail", principale: true }],
    });

    const peOdt = await genererDocumentProjet(mbrDev, "prj_portail", TypeDocumentGenere.PROGRAMME_ESSAI, "odt");
    expect(Buffer.from(peOdt.bytes.subarray(0, 2)).toString("utf8")).toBe("PK");
    const entriesPe = lireArchiveZip(peOdt.bytes);
    const peContent = entriesPe.get("content.xml")?.toString("utf8") ?? "";
    const peStyles = entriesPe.get("styles.xml")?.toString("utf8") ?? "";
    expect(peContent).toContain("Programme D");
    expect(peContent).toContain("Tableau8");
    expect(peContent).toContain("Tableau9");
    expect(peContent).toContain("Tableau7");
    expect(peContent).toContain("#5983b0");
    expect(peContent).toContain("#355269");
    expect(peContent).toContain("#eef3f8");
    expect(peContent).toContain("#94a3b8");
    expect(peContent).toContain("Tableau10");
    expect(peContent).toContain("Sigle");
    expect(peContent).toContain("table:table-header-rows");
    expect(peContent).toContain("right-triangle");
    expect(peContent).toContain("Sommaire");
    expect(peContent).toContain("Essais (méthodologie/description)");
    expect(peContent).toContain("Installation");
    expect(peContent).toContain("Pictures/pe-photo-1.jpg");
    expect(peStyles).toContain("PeFooterMention");
    expect(peStyles).toContain("#999999");
    expect(peStyles).toContain("#f10d0c");
    expect(entriesPe.get("Pictures/pe-photo-1.jpg")).toBeDefined();
    expect(entriesPe.get("Pictures/pe-logo-cellule.png")).toBeDefined();

    const pePdf = await genererDocumentProjet(mbrDev, "prj_portail", TypeDocumentGenere.PROGRAMME_ESSAI, "pdf");
    expect(Buffer.from(pePdf.bytes.subarray(0, 5)).toString("utf8")).toBe("%PDF-");

    const feOds = await genererDocumentProjet(mbrDev, "prj_portail", TypeDocumentGenere.FICHE_EVALUATION, "ods");
    expect(Buffer.from(feOds.bytes.subarray(0, 2)).toString("utf8")).toBe("PK");
    const entriesFe = lireArchiveZip(feOds.bytes);
    const feContent = entriesFe.get("content.xml")?.toString("utf8") ?? "";
    const feChart = entriesFe.get("Object 1/content.xml")?.toString("utf8") ?? "";
    const feManifest = entriesFe.get("META-INF/manifest.xml")?.toString("utf8") ?? "";

    expect(feContent).toContain('table:name="SYNTHESE"');
    expect(feContent).toContain('table:name="CELLULE"');
    expect(feContent).toContain('table:name="TEST 01"');
    expect(feContent).toContain("SUMPRODUCT");
    expect(feContent).toContain("AVERAGEIF");
    expect(feContent).toContain("AVERAGE(");
    expect(feContent).not.toContain("ITEM 1");
    expect(feContent).not.toContain("BILAN");
    expect(feChart).toContain("chart:filled-radar");
    expect(feManifest).toContain("Object 1/content.xml");

    const fePdf = await genererDocumentProjet(mbrDev, "prj_portail", TypeDocumentGenere.FICHE_EVALUATION, "pdf");
    expect(Buffer.from(fePdf.bytes.subarray(0, 5)).toString("utf8")).toBe("%PDF-");
  });

  it("applique strictement le contrôle d'accès (cellule vs opérateur)", async () => {
    const repos = reinitialiserDonnees();
    const op1 = await sessionDe(repos, "usr_porteur_op1");
    const mbrDev = await sessionDe(repos, "usr_mbr_dev1");

    // Opérateur bloqué sur les actions cellule PE / Tests cellule
    await expect(
      enregistrerProgrammeEssai(op1, "prj_portail", { objectifGeneral: "Tentative non autorisée" }),
    ).rejects.toThrow(AccesRefuseError);
    await expect(listerTestsCellule(op1)).rejects.toThrow(AccesRefuseError);
    await expect(obtenirEvaluationCellule(op1, "prj_portail")).rejects.toThrow(AccesRefuseError);
    await expect(
      enregistrerEvaluationCellule(op1, "prj_portail", { notes: { crit_por_ergo_1: 4 } }),
    ).rejects.toThrow(AccesRefuseError);

    // Cellule bloquée sur les endpoints dédiés aux opérateurs
    await expect(listerCampagnesSubjectivesPourParticipant(mbrDev)).rejects.toThrow(AccesRefuseError);
    await expect(obtenirCampagneSubjective(mbrDev, "prj_portail")).rejects.toThrow(AccesRefuseError);
    await expect(
      soumettreReponseTestSubjectif(mbrDev, "prj_portail", {
        notes: { crit_por_ergo_1: 5 },
        avisGeneral: "",
        pointsPositifs: "",
        pointsNegatifs: "",
        recommande: true,
      }),
    ).rejects.toThrow(AccesRefuseError);

    // La cellule liste bien les projets autorisés avec ses tests
    const listeCellule = await listerTestsCellule(mbrDev);
    expect(listeCellule.some((p) => p.projetId === "prj_portail")).toBe(true);
  });
});
