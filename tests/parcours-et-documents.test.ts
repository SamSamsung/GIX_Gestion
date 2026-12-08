import { inflateRawSync } from "node:zlib";
import { beforeEach, describe, expect, it } from "vitest";
import {
  AIDES_REDACTION_CDC,
  AvisRapportEssai,
  PHASES_PLANNING_CDC_DEFAUT,
  QUESTIONS_SUBJECTIVES_DEFAUT,
  SIGNATAIRES_CDC_DEFAUT,
  StatutBrancheAdmin,
  StatutBrancheEssais,
  StatutTestObjectif,
  TypeDocumentGenere,
  TypeNotification,
  calculerCompletionFicheDescriptive,
  calculerSyntheseEssais,
  creerContenuCctpParDefaut,
  type ContenuCCTP,
} from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { AccesRefuseError } from "@/server/access/session";
import { verifierChaineAudit } from "@/server/audit/integrite";
import type { Repositories } from "@/server/data/repositories";
import { supprimerProjet } from "@/server/services/admin";
import { supprimerProjetRapide } from "@/server/services/departement";
import { RegleMetierError } from "@/server/services/erreurs";
import {
  cloturerCampagneTestsSubjectifs,
  deposerCCAPSigneParSA,
  enregistrerCCAPParSA,
  enregistrerCCTP,
  enregistrerCDC,
  enregistrerProgrammeEssai,
  enregistrerRapportEssai,
  enregistrerSTB,
  genererDocumentProjet,
  listerCampagnesSubjectivesPourParticipant,
  listerDossiersMarchesSA,
  mettreAJourTestObjectif,
  obtenirCampagneSubjective,
  obtenirOptionsSTB,
  obtenirParcoursProjet,
  ouvrirCampagneTestsSubjectifs,
  relireCCTPParSA,
  soumettreNouveauBesoinSTB,
  soumettreReponseTestSubjectif,
  validerDepotMarcheParSA,
} from "@/server/services/parcours";
import { creerProjet } from "@/server/services/projet/creation";
import { deciderChangement, soumettreChangement } from "@/server/services/projet/gouvernance";
import { listerProjetsVisibles } from "@/server/services/projets";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

/** Contenu CCTP de test : valeurs par défaut (CONFIG_ORGANISATION) + champs précisés. */
const cctpTest = (o: Partial<ContenuCCTP> & { exigence?: string; commentaireSoumission?: string }) => {
  const { exigence, ...reste } = o;
  return {
    ...creerContenuCctpParDefaut({}),
    ...(exigence !== undefined
      ? {
          rubriquesExigences: [
            { id: "rub_t", titre: "Impression", exigences: [{ id: "exi_t", priorite: "P" as const, description: exigence }] },
          ],
        }
      : {}),
    ...reste,
  };
};

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

/** Lit et décompresse les entrées d'une archive ZIP (.odt) pour vérifier sa conformité ODF. */
function lireEntreesZip(bytes: Uint8Array): { name: string; method: number; content: string }[] {
  const buf = Buffer.from(bytes);
  const entrees: { name: string; method: number; content: string }[] = [];
  let offset = 0;
  while (offset + 4 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf-8");
    const dataStart = offset + 30 + nameLen + extraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compSize);
    const raw = method === 0 ? rawSlice : inflateRawSync(rawSlice);
    entrees.push({ name, method, content: raw.toString("utf-8") });
    offset = dataStart + compSize;
  }
  return entrees;
}

describe("étape 2 : frise parallèle, STB/CDC, marché SA, essais et documents", () => {
  it("dépôt STB par un opérateur, notifications cellule et dashboard Mes projets / Cellule", async () => {
    const op1 = await sessionDe(repos, "usr_porteur_op1"); // Antoine Mercier
    const sa = await sessionDe(repos, "usr_admin_srv"); // Claire Martin
    const lea = await sessionDe(repos, "usr_mbr_dev1"); // Membre de cellule simple
    const julien = await sessionDe(repos, "usr_suiv_dev"); // Suiveur de projet
    const chefDev = await sessionDe(repos, "usr_chef_dev"); // Chef de cellule
    const thomas = await sessionDe(repos, "usr_mbr_dev2"); // Membre Dév. + suiveur de prj_outillage

    const opts = await obtenirOptionsSTB(op1);
    expect(opts.cellules.length).toBeGreaterThanOrEqual(3);
    const optsChef = await obtenirOptionsSTB(chefDev);
    expect(optsChef.cellules.map((c) => c.id)).toEqual(["cel_dev"]);
    expect(optsChef.peutChoisirSuiveur).toBe(true);
    const optsLea = await obtenirOptionsSTB(lea);
    expect(optsLea.cellules.map((c) => c.id)).toEqual(["cel_dev"]);
    expect(optsLea.peutChoisirSuiveur).toBe(false);
    expect((await obtenirOptionsSTB(julien)).cellules.map((c) => c.id)).toEqual(["cel_dev"]);
    await expect(obtenirOptionsSTB(sa)).rejects.toThrow(AccesRefuseError);
    const stbBase = {
      dateEmission: "2026-12-08" as string | null,
      delai: "< 18 mois" as const,
      priorite: "P2" as const,
      budget: "15 000 €",
      division: "Technique",
      specialite: "Baguettes",
      poc: "L. Garnier",
      casUsage: "Exécuter la suite de tests automatisés à chaque fusion.",
      contraintes: "Exécution interne",
      developpementP1: "Exécution automatique des tests unitaires.",
      developpementP2: "Rapport de couverture.",
      developpementP3: "",
      divers: "",
    };

    await expect(
      soumettreNouveauBesoinSTB(lea, {
        ...stbBase,
        nom: "Projet hors cellule membre",
        celluleId: "cel_data",
        casUsage: "Un membre ne peut pas créer dans une autre cellule.",
      }),
    ).rejects.toThrow(AccesRefuseError);

    // Un membre de cellule peut créer un projet/STB dans sa cellule : il devient porteur et seul éditeur de la STB (même s'il tente de s'auto-désigner suiveur)
    const chefDep = await sessionDe(repos, "usr_chef_dep");
    const { projetId: idMembre } = await soumettreNouveauBesoinSTB(lea, {
      ...stbBase,
      nom: "Automatisation tests unitaires",
      celluleId: "cel_dev",
      programmeId: "prg_si",
      suiveurId: "usr_mbr_dev1",
    });
    const projMembre = await repos.projets.trouverParId(idMembre);
    expect(projMembre?.porteurId).toBe("usr_mbr_dev1");
    expect(projMembre?.suiveurId).toBe("usr_suiv_dev");
    const leaApres = await sessionDe(repos, "usr_mbr_dev1");
    expect((await obtenirParcoursProjet(leaApres, idMembre)).droitsParcours.peutEditerSTB).toBe(true);
    await enregistrerSTB(leaApres, idMembre, {
      ...stbBase,
      divers: "Précision par Léa (porteur)",
    });
    for (const tiers of [julien, chefDev, sa, chefDep]) {
      expect((await obtenirParcoursProjet(tiers, idMembre)).droitsParcours.peutEditerSTB).toBe(false);
      await expect(
        enregistrerSTB(tiers, idMembre, {
          ...stbBase,
          casUsage: "Tentative non autorisée sur STB de Léa.",
        }),
      ).rejects.toThrow(AccesRefuseError);
    }

    // Le chef de cellule peut désigner un suiveur actif de sa cellule dès la création STB (refus si autre cellule)
    await expect(
      soumettreNouveauBesoinSTB(chefDev, {
        ...stbBase,
        nom: "Projet suiveur invalide",
        celluleId: "cel_dev",
        suiveurId: "usr_mbr_data",
        casUsage: "Test de contrôle de cellule sur le suiveur choisi.",
      }),
    ).rejects.toThrow(RegleMetierError);

    const { projetId: idChef } = await soumettreNouveauBesoinSTB(chefDev, {
      ...stbBase,
      nom: "Portail qualité interne",
      celluleId: "cel_dev",
      programmeId: "prg_si",
      suiveurId: "usr_mbr_dev2",
      casUsage: "Centraliser les revues de code et indicateurs de test.",
      contraintes: "Hébergement interne",
    });
    const projChef = await repos.projets.trouverParId(idChef);
    expect(projChef?.porteurId).toBe("usr_chef_dev");
    expect(projChef?.suiveurId).toBe("usr_mbr_dev2");

    const { projetId } = await soumettreNouveauBesoinSTB(op1, {
      nom: "Borne d'accueil atelier",
      celluleId: "cel_dev",
      programmeId: "prg_si",
      modeleId: "mod_standard",
      dateEmission: "2026-12-08",
      delai: "< 18 mois",
      priorite: "P1",
      budget: "28 000 €",
      division: "Administration",
      specialite: "Pains au raison",
      poc: "A. Mercier",
      casUsage: "Déployer une borne tactile de pointage et de remontée d'incidents reliée à l'intranet pour 45 opérateurs.",
      contraintes: "Écran utilisable avec gants, hébergement 100% interne.",
      developpementP1: "Pointage opérateur par badge et saisie rapide d'incident.",
      developpementP2: "Tableau récapitulatif chef d'équipe.",
      developpementP3: "",
      divers: "",
    });

    const projet = await repos.projets.trouverParId(projetId);
    expect(projet?.porteurId).toBe("usr_porteur_op1");
    expect(projet?.celluleId).toBe("cel_dev");

    // Requête suivante : le contexte utilisateur inclut désormais le projet déposé dans projetsPortes
    const op1Apres = await sessionDe(repos, "usr_porteur_op1");
    const vue = await obtenirParcoursProjet(op1Apres, projetId);
    expect(vue.parcours.stb.soumis).toBe(true);
    expect(vue.parcours.stb.division).toBe("Administration");
    expect(vue.droitsParcours.peutEditerSTB).toBe(true);
    expect(vue.droitsParcours.peutEditerCDC).toBe(false);
    expect(vue.droitsParcours.peutTelechargerFicheDescriptive).toBe(false);

    // La cellule Développement (Léa, Thomas, Julien, Marc) a reçu la notification BESOIN_STB_DEPOSE
    const notifsLea = await repos.notifications.lister({ destinataireId: "usr_mbr_dev1" });
    expect(notifsLea.some((n) => n.type === TypeNotification.BESOIN_STB_DEPOSE && n.lien === `/projets/${projetId}/parcours`)).toBe(true);

    // Vérifie le découpage "Mes projets (suiveur)" vs "Les projets de la cellule" pour Thomas
    const visiblesThomas = await listerProjetsVisibles(thomas);
    const suivis = visiblesThomas.filter((p) => p.estSuiveur);
    const autresCellule = visiblesThomas.filter((p) => !p.estSuiveur);
    expect(suivis.map((p) => p.id).sort()).toEqual([idChef, "prj_outillage"].sort());
    expect(autresCellule.map((p) => p.id)).toContain(projetId);
    expect(autresCellule.map((p) => p.id)).toContain(idMembre);
    expect(autresCellule.map((p) => p.id)).toContain("prj_portail");
  });

  it("édition STB réservée uniquement au porteur de projet ou au créateur, consultation/téléchargement seuls pour la cellule et les autres rôles", async () => {
    const op1 = await sessionDe(repos, "usr_porteur_op1");
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const julien = await sessionDe(repos, "usr_suiv_dev");
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    const sa = await sessionDe(repos, "usr_admin_srv");
    const chefDep = await sessionDe(repos, "usr_chef_dep");
    const sophie = await sessionDe(repos, "usr_suiv_infra");
    const ines = await sessionDe(repos, "usr_mbr_infra");

    const stbPayload = {
      dateEmission: "2026-12-08" as string | null,
      delai: "< 18 mois" as const,
      priorite: "P1" as const,
      budget: "22 000 €",
      division: "Technique",
      specialite: "Chaussons aux pommes",
      poc: "A. Mercier",
      casUsage: "Besoin fonctionnel suffisamment détaillé pour validation.",
      contraintes: "Hébergement interne",
      developpementP1: "Socle de traçabilité.",
      developpementP2: "Exports PDF.",
      developpementP3: "",
      divers: "",
    };

    // 1 & 2. Sur un projet déposé par op1, seul op1 peut modifier la STB ; tous les autres rôles sont en lecture seule
    const { projetId: idOp } = await soumettreNouveauBesoinSTB(op1, {
      nom: "Outil de traçabilité atelier",
      celluleId: "cel_dev",
      programmeId: "prg_si",
      ...stbPayload,
    });
    const op1Apres = await sessionDe(repos, "usr_porteur_op1");
    expect((await obtenirParcoursProjet(op1Apres, idOp)).droitsParcours.peutEditerSTB).toBe(true);
    await enregistrerSTB(op1Apres, idOp, { ...stbPayload, divers: "Précision opérateur" });

    for (const s of [lea, julien, chefDev, sa, chefDep]) {
      const vue = await obtenirParcoursProjet(s, idOp);
      expect(vue.droitsParcours.peutEditerSTB).toBe(false);
      await expect(enregistrerSTB(s, idOp, stbPayload)).rejects.toThrow(AccesRefuseError);
      const pdf = await genererDocumentProjet(s, idOp, TypeDocumentGenere.STB, "pdf");
      expect(pdf.bytes.length).toBeGreaterThan(0);
    }

    // 3. Sur prj_cloud (créé par le suiveur Sophie), Sophie est aussi porteur et peut éditer la STB, pas Inès (membre cellule)
    expect((await obtenirParcoursProjet(sophie, "prj_cloud")).droitsParcours.peutEditerSTB).toBe(true);
    await enregistrerSTB(sophie, "prj_cloud", stbPayload);
    expect((await obtenirParcoursProjet(ines, "prj_cloud")).droitsParcours.peutEditerSTB).toBe(false);
    await expect(enregistrerSTB(ines, "prj_cloud", stbPayload)).rejects.toThrow(AccesRefuseError);

    // 4. Si le chef de cellule crée un projet (via soumettreNouveauBesoinSTB ou creerProjet sans porteur externe), il devient porteur
    const { projetId: idChefStb } = await soumettreNouveauBesoinSTB(chefDev, {
      nom: "Projet STB chef cellule",
      celluleId: "cel_dev",
      ...stbPayload,
    });
    expect((await repos.projets.trouverParId(idChefStb))?.porteurId).toBe("usr_chef_dev");
    const chefApres1 = await sessionDe(repos, "usr_chef_dev");
    expect((await obtenirParcoursProjet(chefApres1, idChefStb)).droitsParcours.peutEditerSTB).toBe(true);
    await enregistrerSTB(chefApres1, idChefStb, { ...stbPayload, divers: "Maj chef STB" });
    for (const autre of [lea, julien]) {
      expect((await obtenirParcoursProjet(autre, idChefStb)).droitsParcours.peutEditerSTB).toBe(false);
      await expect(enregistrerSTB(autre, idChefStb, stbPayload)).rejects.toThrow(AccesRefuseError);
    }

    const idChefAssistant = await creerProjet(chefDev, {
      modeleId: "mod_standard",
      programmeId: "prg_si",
      celluleId: "cel_dev",
      suiveurId: "usr_suiv_dev",
      porteurId: null,
      nom: "Projet assistant sans opérateur externe",
      description: "Projet créé en interne par le chef de cellule",
      objectifs: "Objectifs complets pour le projet assistant",
      beneficiaires: "Cellule Dév",
    });
    expect((await repos.projets.trouverParId(idChefAssistant))?.porteurId).toBe("usr_chef_dev");
    const chefApres2 = await sessionDe(repos, "usr_chef_dev");
    expect((await obtenirParcoursProjet(chefApres2, idChefAssistant)).droitsParcours.peutEditerSTB).toBe(true);
    await enregistrerSTB(chefApres2, idChefAssistant, stbPayload);
    for (const autre of [lea, julien]) {
      expect((await obtenirParcoursProjet(autre, idChefAssistant)).droitsParcours.peutEditerSTB).toBe(false);
      await expect(enregistrerSTB(autre, idChefAssistant, stbPayload)).rejects.toThrow(AccesRefuseError);
    }
  });

  it("cahier des charges facultatif (NON_REQUIS puis FINALISE) avec contrôle d'accès", async () => {
    const op1 = await sessionDe(repos, "usr_porteur_op1");
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const sa = await sessionDe(repos, "usr_admin_srv");

    const baseCdc = {
      objet: "",
      justificationBesoin: "",
      anneeNotificationMarche: "",
      modifications: [],
      documentsReference: "",
      sigles: [],
      contexteBesoin: "",
      correspondants: "",
      rubriquesExigences: [],
      annexeSchemaDescription: "",
      annexeSchemaImageDataUrl: null,
      annexeSchemaImageNom: null,
      annexePlanningPhases: PHASES_PLANNING_CDC_DEFAUT.map((p) => ({ ...p })),
      signataires: SIGNATAIRES_CDC_DEFAUT.map((s) => ({ ...s })),
    };

    await expect(
      enregistrerCDC(op1, "prj_outillage", {
        ...baseCdc,
        statut: "FINALISE",
        objet: "Test",
      }),
    ).rejects.toThrow(AccesRefuseError);
    await expect(
      enregistrerCDC(sa, "prj_outillage", {
        ...baseCdc,
        statut: "NON_REQUIS",
      }),
    ).rejects.toThrow(AccesRefuseError);

    await expect(
      enregistrerCDC(lea, "prj_outillage", {
        ...baseCdc,
        statut: "EN_COURS",
        annexeSchemaImageDataUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow(RegleMetierError);

    await enregistrerCDC(lea, "prj_outillage", {
      ...baseCdc,
      statut: "NON_REQUIS",
    });
    let vue = await obtenirParcoursProjet(lea, "prj_outillage");
    expect(vue.parcours.cdc.statut).toBe("NON_REQUIS");

    await enregistrerCDC(lea, "prj_outillage", {
      statut: "FINALISE",
      objet: "Pipeline CI/CD unifié et registre d'artefacts interne.",
      justificationBesoin: "Réduction des temps de livraison et traçabilité complète.",
      anneeNotificationMarche: "2027",
      modifications: [
        {
          id: "m1",
          indiceDate: "V1 — 12/2026",
          descriptif: "Initialisation",
          partiesConcernees: "Cellule Dév.",
        },
      ],
      documentsReference: "STB PRJ-003\nCharte DevSecOps",
      sigles: [{ id: "s1", sigle: "CI", signification: "Intégration Continue" }],
      contexteBesoin: "Outils hétérogènes entre équipes.",
      correspondants: "Léa Garnier · Thomas Roux",
      rubriquesExigences: [
        {
          id: "r1",
          titre: "Chaîne CI/CD",
          exigences: [
            { id: "e1", priorite: "P", description: "Zéro accès internet en production." },
            { id: "e2", priorite: "S", description: "Build < 5 min sur 100 % des dépôts pilotes." },
          ],
        },
      ],
      annexeSchemaDescription: "Architecture runners internes.",
      annexeSchemaImageDataUrl: null,
      annexeSchemaImageNom: null,
      annexePlanningPhases: PHASES_PLANNING_CDC_DEFAUT.map((p) => ({ ...p })),
      signataires: [
        {
          id: "sig_cust_1",
          lieuDate: "À Palaiseau, le 08/12/2026",
          titre: "L'Ingénieure",
          nom: "Claire DURAND",
          fonction: "Cheffe de projet DevSecOps",
        },
      ],
    });
    vue = await obtenirParcoursProjet(lea, "prj_outillage");
    expect(vue.parcours.cdc.statut).toBe("FINALISE");
    expect(vue.parcours.cdc.rubriquesExigences[0]?.exigences).toHaveLength(2);
    expect(vue.parcours.cdc.signataires[0]?.nom).toBe("Claire DURAND");
  });

  it("branche administrative : boucle CCTP ⇄ SA → CCAP → dépôt marché → acte d'engagement et point de non-retour", async () => {
    const op1 = await sessionDe(repos, "usr_porteur_op1");
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const julien = await sessionDe(repos, "usr_suiv_dev");
    const sa = await sessionDe(repos, "usr_admin_srv");
    const chefDep = await sessionDe(repos, "usr_chef_dep");

    const { projetId } = await soumettreNouveauBesoinSTB(op1, {
      nom: "Système d'étiquetage logistique",
      celluleId: "cel_dev",
      programmeId: "prg_si",
      dateEmission: "2026-12-08",
      delai: "< 18 mois",
      priorite: "P2",
      budget: "",
      division: "Vente",
      specialite: "",
      poc: "A. Mercier",
      casUsage: "Imprimer les étiquettes de colis avec code-barres 2D depuis l'ERP interne pour 20 préparateurs.",
      contraintes: "Résistance humidité entrepôt.",
      developpementP1: "Impression étiquettes 2D depuis l'ERP.",
      developpementP2: "",
      developpementP3: "",
      divers: "",
    });

    // La SA ne peut pas rédiger le CCTP ; la cellule ne peut pas valider côté SA
    await expect(
      enregistrerCCTP(
        sa,
        projetId,
        cctpTest({
          objet: "Fourniture imprimantes",
          contexteBesoin: "20 imprimantes industrielles réseau",
          exigence: "20 imprimantes industrielles réseau",
        }),
        false,
      ),
    ).rejects.toThrow(AccesRefuseError);
    await expect(relireCCTPParSA(lea, projetId, "VALIDE", "Ok")).rejects.toThrow(AccesRefuseError);

    // 1. La cellule soumet le CCTP v1 à la SA
    await enregistrerCCTP(
      lea,
      projetId,
      cctpTest({
        objet: "Acquisition et intégration de 20 imprimantes industrielles",
        contexteBesoin: "Fourniture, paramétrage réseau interne et pilotes ERP Linux/Windows.",
        exigence: "Protocole IPP sécurisé et jeu de pièces de rechange sur 3 ans.",
      }),
      true,
    );
    let vue = await obtenirParcoursProjet(lea, projetId);
    expect(vue.parcours.statutAdmin).toBe(StatutBrancheAdmin.CCTP_SOUMIS_SA);
    expect(vue.parcours.cctp.version).toBe(1);
    const notifsSA = await repos.notifications.lister({ destinataireId: "usr_admin_srv" });
    expect(notifsSA.some((n) => n.type === TypeNotification.CCTP_A_RELIRE)).toBe(true);

    // 2. La SA demande des modifications → retour cellule
    await relireCCTPParSA(
      sa,
      projetId,
      "MODIFICATIONS_DEMANDEES",
      "Ajouter le délai maximal d'intervention SAV (J+1 ouvré).",
    );
    vue = await obtenirParcoursProjet(lea, projetId);
    expect(vue.parcours.statutAdmin).toBe(StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES);
    const notifsLea = await repos.notifications.lister({ destinataireId: "usr_mbr_dev1" });
    expect(notifsLea.some((n) => n.type === TypeNotification.CCTP_MODIFICATIONS)).toBe(true);

    // 3. La cellule modifie et resoumet v2
    await enregistrerCCTP(
      lea,
      projetId,
      cctpTest({
        objet: "Acquisition et intégration de 20 imprimantes industrielles",
        contexteBesoin: "Fourniture, paramétrage réseau interne et pilotes ERP Linux/Windows.",
        exigence: "Protocole IPP sécurisé ; garantie SAV sur site sous J+1 ouvré pendant 3 ans.",
        commentaireSoumission: "Délai SAV J+1 ajouté en clauses techniques.",
      }),
      true,
    );
    vue = await obtenirParcoursProjet(lea, projetId);
    expect(vue.parcours.cctp.version).toBe(2);
    expect(vue.parcours.statutAdmin).toBe(StatutBrancheAdmin.CCTP_SOUMIS_SA);

    // 4. La SA valide le CCTP → verrouillage édition côté cellule
    await relireCCTPParSA(sa, projetId, "VALIDE", "CCTP complet et conforme pour rédaction du CCAP.");
    vue = await obtenirParcoursProjet(sa, projetId);
    expect(vue.parcours.statutAdmin).toBe(StatutBrancheAdmin.CCTP_VALIDE);
    expect(
      (await repos.notifications.lister({ destinataireId: "usr_mbr_dev1" })).some(
        (n) => n.type === TypeNotification.CCTP_VALIDE,
      ),
    ).toBe(true);
    await expect(
      enregistrerCCTP(
        lea,
        projetId,
        cctpTest({
          objet: "Tentative modification après validation",
          contexteBesoin: "Description suffisante pour test",
          exigence: "Description suffisante pour test",
        }),
        false,
      ),
    ).rejects.toThrow(RegleMetierError);

    // 5. La SA rédige le CCAP, valide le dépôt externe du marché, puis dépose le CCAP signé
    await enregistrerCCAPParSA(sa, projetId, {
      clausesAdministratives: "Marché public à prix global et forfaitaire.",
      penalitesRetard: "1/1000e par jour calendaire de retard.",
      modalitesPaiement: "Paiement à 30 jours après service fait.",
      garantiesAssurances: "Garantie constructeur 36 mois et RC professionnelle.",
    });
    await validerDepotMarcheParSA(sa, projetId, { referenceMarche: "M-2026-099-LOG", dateDepot: "2026-12-01" });
    await deposerCCAPSigneParSA(sa, projetId, {
      ccapSigneNomFichier: "CCAP-M-2026-099-signe.pdf",
      dateSignatureActe: "2026-12-05",
      montantEngageCentimes: 15_000_000,
      commentaireActe: "Notification envoyée au titulaire retenu.",
    });

    vue = await obtenirParcoursProjet(lea, projetId);
    expect(vue.parcours.statutAdmin).toBe(StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE);
    expect(vue.pointNonRetour).toBe(true);
    expect(
      (await repos.notifications.lister({ destinataireId: "usr_mbr_dev1" })).some(
        (n) => n.type === TypeNotification.ACTE_ENGAGEMENT_SIGNE,
      ),
    ).toBe(true);

    const dossiersSA = await listerDossiersMarchesSA(sa);
    const dossier = dossiersSA.dossiers.find((d) => d.projetId === projetId);
    expect(dossier?.acteEngagementSigne).toBe(true);
    expect(dossier?.referenceMarche).toBe("M-2026-099-LOG");

    // 6. Garde-fous Point de non-retour sur le financement : suppression interdite + baisse budget sous l'engagé interdite
    await expect(
      supprimerProjet(chefDep, projetId, "Tentative de suppression après acte d'engagement."),
    ).rejects.toThrow(RegleMetierError);
    await expect(supprimerProjetRapide(chefDep, "prj_portail")).rejects.toThrow(RegleMetierError);

    // prj_portail a 380 000 € engagés (38_000_000) pour un budget initial de 420 000 € : baisser à 300 000 € doit échouer
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    await expect(
      soumettreChangement(lea, "prj_portail", {
        titre: "Tentative budget par membre cellule",
        justification: "Test de contrôle des droits sur le budget",
        impacts: "Aucun impact car refusé côté serveur",
        valeur: { type: "BUDGET", budgetTotal: 43_000_000 },
      }),
    ).rejects.toBeInstanceOf(AccesRefuseError);

    const chgBaisseId = await soumettreChangement(chefDev, "prj_portail", {
      titre: "Réduction enveloppe sous le montant signé",
      justification: "Test garde-fou point de non-retour",
      impacts: "Incompatibilité avec le marché signé",
      valeur: { type: "BUDGET", budgetTotal: 30_000_000 },
    });
    await expect(deciderChangement(julien, chgBaisseId, true, "Tentative")).rejects.toThrow(RegleMetierError);

    // En revanche, augmenter le budget au-dessus du montant engagé reste possible
    const chgHausseId = await soumettreChangement(chefDev, "prj_portail", {
      titre: "Avenant d'extension",
      justification: "Ajout de connecteurs SSO",
      impacts: "Enveloppe ajustée au-dessus du marché signé",
      valeur: { type: "BUDGET", budgetTotal: 45_000_000 },
    });
    await deciderChangement(julien, chgHausseId, true, "Validé");
    expect((await repos.projets.trouverParId("prj_portail"))?.budgetTotal).toBe(45_000_000);
  });

  it("branche essais : tests objectifs, campagne subjective multi-opérateurs, calcul de moyennes et rapport finalisé", async () => {
    const hugo = await sessionDe(repos, "usr_mbr_data"); // cellule DATA (prj_satisfaction, statutEssais NON_DEMARREE)
    const julien = await sessionDe(repos, "usr_suiv_dev");
    const chefDev = await sessionDe(repos, "usr_chef_dev");
    const sa = await sessionDe(repos, "usr_admin_srv");
    const chefDep = await sessionDe(repos, "usr_chef_dep");
    const op1 = await sessionDe(repos, "usr_porteur_op1"); // Antoine (non porteur de prj_satisfaction, mais notifié !)
    const op2 = await sessionDe(repos, "usr_porteur_op2"); // Nadia (porteur de prj_satisfaction)

    // Un opérateur ne peut jamais créer le programme d'essai ni modifier/exécuter les tests objectifs
    await expect(
      enregistrerProgrammeEssai(op2, "prj_satisfaction", {
        objectifGeneral: "Tentative opérateur",
        protocole: "",
        conditionsEssai: "",
        testsObjectifs: [],
        questionsSubjectives: QUESTIONS_SUBJECTIVES_DEFAUT,
      }),
    ).rejects.toThrow(AccesRefuseError);

    await enregistrerProgrammeEssai(hugo, "prj_satisfaction", {
      objectifGeneral: "Valider le questionnaire de satisfaction post-clôture et l'export baromètre.",
      protocole: "Tests techniques de collecte par la cellule suivis d'une évaluation par les opérateurs.",
      conditionsEssai: "Environnement de qualification avec échantillon représentatif.",
      testsObjectifs: [
        { code: "OBJ-01", intitule: "Temps de réponse collecte", methode: "Mesure sur 20 requêtes", cibleAttendue: "< 200 ms" },
        { code: "OBJ-02", intitule: "Anonymisation des répondants", methode: "Audit schéma base", cibleAttendue: "100 % conforme" },
      ],
      questionsSubjectives: QUESTIONS_SUBJECTIVES_DEFAUT,
    });

    let vue = await obtenirParcoursProjet(hugo, "prj_satisfaction");
    expect(vue.parcours.statutEssais).toBe(StatutBrancheEssais.PROGRAMME_REDIGE);
    expect(vue.parcours.programmeEssai.testsObjectifs).toHaveLength(2);

    const [t1, t2] = vue.parcours.programmeEssai.testsObjectifs;
    await expect(
      mettreAJourTestObjectif(op2, "prj_satisfaction", t1!.id, {
        statut: StatutTestObjectif.CONFORME,
        resultatMesure: "Tentative",
        commentaire: "",
      }),
    ).rejects.toThrow(AccesRefuseError);

    await mettreAJourTestObjectif(hugo, "prj_satisfaction", t1!.id, {
      statut: StatutTestObjectif.CONFORME,
      resultatMesure: "145 ms",
      commentaire: "Cible respectée.",
    });
    await mettreAJourTestObjectif(hugo, "prj_satisfaction", t2!.id, {
      statut: StatutTestObjectif.NON_CONFORME,
      resultatMesure: "Champ IP encore journalisé",
      commentaire: "Correctif de masquage prévu.",
    });

    // Ouverture de la campagne subjective : TOUS les opérateurs actifs doivent être notifiés
    await ouvrirCampagneTestsSubjectifs(hugo, "prj_satisfaction");
    const notifsOp1 = await repos.notifications.lister({ destinataireId: "usr_porteur_op1" });
    const notifsOp2 = await repos.notifications.lister({ destinataireId: "usr_porteur_op2" });
    expect(notifsOp1.some((n) => n.type === TypeNotification.TEST_SUBJECTIF_A_REPONDRE && n.lien === "/essais/prj_satisfaction")).toBe(true);
    expect(notifsOp2.some((n) => n.type === TypeNotification.TEST_SUBJECTIF_A_REPONDRE && n.lien === "/essais/prj_satisfaction")).toBe(true);

    // Seuls les opérateurs peuvent accéder aux campagnes subjectives et y répondre (pas cellule, suiveur, chef cellule, SA ni chef dép.)
    for (const nonOp of [hugo, julien, chefDev, sa, chefDep]) {
      await expect(listerCampagnesSubjectivesPourParticipant(nonOp)).rejects.toThrow(AccesRefuseError);
      await expect(obtenirCampagneSubjective(nonOp, "prj_satisfaction")).rejects.toThrow(AccesRefuseError);
      await expect(
        soumettreReponseTestSubjectif(nonOp, "prj_satisfaction", {
          notes: { q_ergonomie: 4, q_adequation: 4, q_fiabilite: 4, q_gain: 4, q_deploiement: 4 },
          avisGeneral: "Non opérateur",
          pointsPositifs: "",
          pointsNegatifs: "",
          recommande: true,
        }),
      ).rejects.toThrow(AccesRefuseError);
    }
    expect((await obtenirParcoursProjet(hugo, "prj_satisfaction")).droitsParcours.peutRepondreSubjectif).toBe(false);
    expect((await obtenirParcoursProjet(chefDep, "prj_satisfaction")).droitsParcours.peutRepondreSubjectif).toBe(false);

    // Le porteur du projet (op2) accède au parcours essais en lecture seule sur les tests objectifs et peut répondre au subjectif
    const vueOp2 = await obtenirParcoursProjet(op2, "prj_satisfaction");
    expect(vueOp2.droitsParcours.peutGererEssais).toBe(false);
    expect(vueOp2.droitsParcours.peutRepondreSubjectif).toBe(true);
    expect(vueOp2.parcours.programmeEssai.testsObjectifs).toHaveLength(2);

    // Les deux opérateurs voient la campagne dans /essais avec la synthèse et le détail des tests objectifs déjà faits par la cellule
    const campagnesOp1 = await listerCampagnesSubjectivesPourParticipant(op1);
    const campSatOp1 = campagnesOp1.find((c) => c.projetId === "prj_satisfaction");
    expect(campSatOp1?.syntheseObjectifs).toMatchObject({
      total: 2,
      testes: 2,
      conformes: 1,
      nonConformes: 1,
      tauxConformite: 50,
    });
    const detailOp1 = await obtenirCampagneSubjective(op1, "prj_satisfaction");
    expect(detailOp1.questions).toHaveLength(QUESTIONS_SUBJECTIVES_DEFAUT.length);
    expect(detailOp1.syntheseObjectifs).toMatchObject({
      total: 2,
      testes: 2,
      conformes: 1,
      nonConformes: 1,
      tauxConformite: 50,
    });
    expect(detailOp1.testsObjectifs).toHaveLength(2);
    expect(detailOp1.testsObjectifs[0]).toMatchObject({
      code: "OBJ-01",
      statut: StatutTestObjectif.CONFORME,
      resultatMesure: "145 ms",
    });
    expect(detailOp1.testsObjectifs[1]).toMatchObject({
      code: "OBJ-02",
      statut: StatutTestObjectif.NON_CONFORME,
      resultatMesure: "Champ IP encore journalisé",
    });

    // Note hors borne [1..5] refusée
    await expect(
      soumettreReponseTestSubjectif(op1, "prj_satisfaction", {
        notes: { q_ergonomie: 6, q_adequation: 4, q_fiabilite: 4, q_gain: 5, q_deploiement: 4 },
        avisGeneral: "Invalide",
        pointsPositifs: "",
        pointsNegatifs: "",
        recommande: true,
      }),
    ).rejects.toThrow(RegleMetierError);

    // Réponses de 2 opérateurs (Antoine et Nadia)
    await soumettreReponseTestSubjectif(op1, "prj_satisfaction", {
      notes: { q_ergonomie: 5, q_adequation: 4, q_fiabilite: 4, q_gain: 5, q_deploiement: 4 }, // moy 4.4
      avisGeneral: "Très bon ressenti global.",
      pointsPositifs: "Gain de temps évident",
      pointsNegatifs: "Documentation à enrichir",
      recommande: true,
    });
    await soumettreReponseTestSubjectif(op2, "prj_satisfaction", {
      notes: { q_ergonomie: 3, q_adequation: 4, q_fiabilite: 2, q_gain: 3, q_deploiement: 2 }, // moy 2.8
      avisGeneral: "Corriger le masquage avant généralisation.",
      pointsPositifs: "Interface claire",
      pointsNegatifs: "Conformité anonymat à finaliser",
      recommande: false,
    });

    vue = await obtenirParcoursProjet(hugo, "prj_satisfaction");
    expect(vue.syntheseEssais.objectifs.conformes).toBe(1);
    expect(vue.syntheseEssais.objectifs.nonConformes).toBe(1);
    expect(vue.syntheseEssais.objectifs.tauxConformite).toBe(50);
    expect(vue.syntheseEssais.subjectifs.nbRepondants).toBe(2);
    expect(vue.syntheseEssais.subjectifs.tauxRecommandation).toBe(50);
    // Moyenne par question : [4, 4, 3, 4, 3] => moyenne globale = 3.6
    expect(vue.syntheseEssais.subjectifs.moyenneGlobale).toBe(3.6);
    expect(calculerSyntheseEssais(vue.parcours.programmeEssai, vue.reponsesSubjectives).subjectifs.moyenneGlobale).toBe(3.6);

    // Finalisation du rapport d'essai : clôture la campagne subjective et notifie le porteur du projet (Nadia)
    await enregistrerRapportEssai(hugo, "prj_satisfaction", {
      conclusion: "Déploiement envisageable après correction de la règle OBJ-02.",
      recommandation: AvisRapportEssai.FAVORABLE_AVEC_RESERVES,
      finaliser: true,
    });
    vue = await obtenirParcoursProjet(hugo, "prj_satisfaction");
    expect(vue.parcours.statutEssais).toBe(StatutBrancheEssais.RAPPORT_FINALISE);
    expect(vue.parcours.programmeEssai.campagneSubjectiveStatut).toBe("CLOTUREE");
    expect(vue.parcours.rapportEssai.finalise).toBe(true);
    expect(
      (await repos.notifications.lister({ destinataireId: "usr_porteur_op2" })).some(
        (n) => n.type === TypeNotification.RAPPORT_ESSAI_PRET,
      ),
    ).toBe(true);

    // Clôture manuelle idempotente et vérifications audit
    await cloturerCampagneTestsSubjectifs(hugo, "prj_satisfaction");
    expect(verifierChaineAudit(await repos.audit.listerChronologique())).toMatchObject({ integre: true });
  });

  it("génération documentaire PDF, LibreOffice (.odt / .ods STB) et RBAC Fiche descriptive", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const op1 = await sessionDe(repos, "usr_porteur_op1"); // porteur de prj_portail
    const sa = await sessionDe(repos, "usr_admin_srv");

    // Porteur : peut télécharger la STB de son projet (PDF & ODS), mais PAS la fiche descriptive cellule
    const stbOp = await genererDocumentProjet(op1, "prj_portail", TypeDocumentGenere.STB, "pdf");
    const texteStbPdf = Buffer.from(stbOp.bytes).toString("latin1");
    expect(texteStbPdf.startsWith("%PDF-1.4")).toBe(true);
    expect(texteStbPdf).toContain("SPECIFICATION TECHNIQUE DU BESOIN");
    expect(texteStbPdf).toContain("Portail collaborateurs");
    expect(texteStbPdf).toContain("Administration");
    expect(texteStbPdf).toContain("DIFFUSION RESTREINTE");
    expect(texteStbPdf).toContain("/DCTDecode");
    expect(texteStbPdf).toContain("/Im1 Do");
    expect(texteStbPdf).not.toContain("GIX Gestion");
    await expect(
      genererDocumentProjet(op1, "prj_portail", TypeDocumentGenere.FICHE_DESCRIPTIVE, "pdf"),
    ).rejects.toThrow(AccesRefuseError);

    // Export officiel STB en LibreOffice Writer (.odt) fidèle au gabarit
    const stbOdt = await genererDocumentProjet(op1, "prj_portail", TypeDocumentGenere.STB, "odt");
    expect(stbOdt.mime).toBe("application/vnd.oasis.opendocument.text");
    expect(stbOdt.nomFichier).toMatch(/\.odt$/);
    const entreesStbOdt = lireEntreesZip(stbOdt.bytes);
    expect(entreesStbOdt[0]?.name).toBe("mimetype");
    expect(entreesStbOdt[0]?.method).toBe(0);
    expect(entreesStbOdt[0]?.content).toBe("application/vnd.oasis.opendocument.text");
    const nomsStbOdt = entreesStbOdt.map((e) => e.name);
    expect(nomsStbOdt.some((n) => n.startsWith("Pictures/stb-filigrane."))).toBe(true);
    const manifestStbOdt = entreesStbOdt.find((e) => e.name === "META-INF/manifest.xml")!.content;
    expect(manifestStbOdt).toContain("Pictures/stb-filigrane.");
    const stylesStbOdt = entreesStbOdt.find((e) => e.name === "styles.xml")!.content;
    expect(stylesStbOdt).toContain(CONFIG_ORGANISATION.identite.mentionDiffusion);
    const contentStbOdt = entreesStbOdt.find((e) => e.name === "content.xml")!.content;
    expect(contentStbOdt).toContain("SPECIFICATION TECHNIQUE DU BESOIN");
    expect(contentStbOdt).toContain("#2a6099");
    expect(contentStbOdt).toContain("Portail collaborateurs");
    expect(contentStbOdt).toContain("Administration");
    expect(contentStbOdt).toContain("A. Mercier");
    expect(contentStbOdt).toContain("CAS USAGE :");
    expect(contentStbOdt).toContain("DEVELOPPEMENT :");
    expect(contentStbOdt).toContain("Pictures/stb-filigrane.");

    // Export officiel STB en LibreOffice Calc (.ods) alimenté par CONFIG_ORGANISATION
    const stbOds = await genererDocumentProjet(op1, "prj_portail", TypeDocumentGenere.STB, "ods");
    expect(stbOds.mime).toBe("application/vnd.oasis.opendocument.spreadsheet");
    expect(stbOds.nomFichier).toMatch(/\.ods$/);
    const entreesOds = lireEntreesZip(stbOds.bytes);
    expect(entreesOds[0]?.name).toBe("mimetype");
    expect(entreesOds[0]?.method).toBe(0);
    expect(entreesOds[0]?.content).toBe("application/vnd.oasis.opendocument.spreadsheet");
    const nomsOds = entreesOds.map((e) => e.name);
    expect(nomsOds.some((n) => n.startsWith("Pictures/1000000100000800000008001C471E31."))).toBe(true);
    expect(nomsOds).toContain("styles.xml");
    expect(nomsOds).toContain("META-INF/manifest.xml");
    const stylesOds = entreesOds.find((e) => e.name === "styles.xml")!.content;
    expect(stylesOds).toContain(CONFIG_ORGANISATION.identite.mentionDiffusion);
    const contentOds = entreesOds.find((e) => e.name === "content.xml")!.content;
    expect(contentOds).toContain("Portail collaborateurs");
    expect(contentOds).toContain("Administration");
    expect(contentOds).toContain("A. Mercier");
    expect(contentOds).toContain("Regrouper 6 intranets");
    expect(contentOds).toContain("val1");
    expect(contentOds).toContain("val2");
    expect(contentOds).toContain("val3");
    expect(contentOds).toContain("val4");
    for (const sp of CONFIG_ORGANISATION.stb.specialites) {
      expect(contentOds).toContain(sp);
    }

    // Le format .ods est refusé pour les autres types de documents
    await expect(
      genererDocumentProjet(lea, "prj_portail", TypeDocumentGenere.CDC, "ods"),
    ).rejects.toThrow(RegleMetierError);

    // Export officiel CDC (ODT + PDF) : logos, couverture, sommaire, Exi_<Rubrique> i_j, annexes & signataires, sans aides jaunes ni parenthèses méta
    const cdcOdt = await genererDocumentProjet(lea, "prj_portail", TypeDocumentGenere.CDC, "odt");
    const entreesCdcOdt = lireEntreesZip(cdcOdt.bytes);
    const nomsCdcOdt = entreesCdcOdt.map((e) => e.name);
    expect(nomsCdcOdt.some((n) => n.startsWith("Pictures/logo-cellule."))).toBe(true);
    expect(nomsCdcOdt.some((n) => n.startsWith("Pictures/logo-entite."))).toBe(true);
    const manifestCdc = entreesCdcOdt.find((e) => e.name === "META-INF/manifest.xml")!.content;
    expect(manifestCdc).toContain("Pictures/logo-cellule.");
    expect(manifestCdc).toContain("Pictures/logo-entite.");
    const stylesCdc = entreesCdcOdt.find((e) => e.name === "styles.xml")!.content;
    expect(stylesCdc).toContain(CONFIG_ORGANISATION.identite.mentionDiffusion);
    expect(stylesCdc).toContain(CONFIG_ORGANISATION.identite.piedDePageCellule);
    const contentCdc = entreesCdcOdt.find((e) => e.name === "content.xml")!.content;
    expect(contentCdc).toContain("CAHIER DES CHARGES (CDC)");
    expect(contentCdc).toContain(CONFIG_ORGANISATION.identite.groupe);
    expect(contentCdc).toContain("Modifications successives");
    expect(contentCdc).toContain("Table des matières");
    expect(contentCdc).toContain("Primordial (P)");
    expect(contentCdc).toContain("Souhaitable (S)");
    expect(contentCdc).toContain("Exi_Authentification et annuaire 1_1");
    expect(contentCdc).toContain("Annexe 1");
    expect(contentCdc).toContain("Annexe 2");
    expect(contentCdc).toContain(CONFIG_ORGANISATION.signatairesParDefaut[1]!.nom);
    expect(contentCdc).toContain(CONFIG_ORGANISATION.signatairesParDefaut[2]!.nom);
    for (const interdit of [
      "#ffff38",
      "#ffff00",
      AIDES_REDACTION_CDC.objet,
      AIDES_REDACTION_CDC.documentsReference,
      AIDES_REDACTION_CDC.contexteBesoin,
      "Rubrique Item",
      "ajouter des items",
    ]) {
      expect(contentCdc, `CDC ODT ne doit pas contenir ${interdit}`).not.toContain(interdit);
      expect(stylesCdc, `CDC ODT styles ne doit pas contenir ${interdit}`).not.toContain(interdit);
    }

    const cdcPdf = await genererDocumentProjet(lea, "prj_portail", TypeDocumentGenere.CDC, "pdf");
    const texteCdcPdf = Buffer.from(cdcPdf.bytes).toString("latin1");
    expect(texteCdcPdf).toContain("/Subtype /Image");
    expect(texteCdcPdf).toContain(CONFIG_ORGANISATION.identite.mentionDiffusion);
    expect(texteCdcPdf).toContain(CONFIG_ORGANISATION.identite.piedDePageCellule);
    expect(texteCdcPdf).toContain("CAHIER DES CHARGES");
    expect(texteCdcPdf).toContain("Table des mati");
    expect(texteCdcPdf).toContain("Exi_Authentification et annuaire 1_1");
    expect(texteCdcPdf).toContain(CONFIG_ORGANISATION.signatairesParDefaut[1]!.nom);
    expect(texteCdcPdf).toContain(CONFIG_ORGANISATION.signatairesParDefaut[2]!.nom);
    for (const interditPdf of [
      "Description de l",
      "Liste de tous les documents",
      "Quel est le contexte",
      "Rubrique Item",
      "ajouter des items",
    ]) {
      expect(texteCdcPdf, `CDC PDF ne doit pas contenir ${interditPdf}`).not.toContain(interditPdf);
    }

    // Les signataires modifiés par projet se répercutent dans les exports CDC ODT & PDF
    const vueCdcPortail = await obtenirParcoursProjet(lea, "prj_portail");
    await enregistrerCDC(lea, "prj_portail", {
      statut: "FINALISE",
      objet: vueCdcPortail.parcours.cdc.objet,
      justificationBesoin: vueCdcPortail.parcours.cdc.justificationBesoin,
      anneeNotificationMarche: vueCdcPortail.parcours.cdc.anneeNotificationMarche,
      modifications: vueCdcPortail.parcours.cdc.modifications,
      documentsReference: vueCdcPortail.parcours.cdc.documentsReference,
      sigles: vueCdcPortail.parcours.cdc.sigles,
      contexteBesoin: vueCdcPortail.parcours.cdc.contexteBesoin,
      correspondants: vueCdcPortail.parcours.cdc.correspondants,
      rubriquesExigences: vueCdcPortail.parcours.cdc.rubriquesExigences,
      annexeSchemaDescription: vueCdcPortail.parcours.cdc.annexeSchemaDescription,
      annexeSchemaImageDataUrl: vueCdcPortail.parcours.cdc.annexeSchemaImageDataUrl,
      annexeSchemaImageNom: vueCdcPortail.parcours.cdc.annexeSchemaImageNom,
      annexePlanningPhases: vueCdcPortail.parcours.cdc.annexePlanningPhases,
      signataires: [
        {
          id: "sig_p1",
          lieuDate: "À Lyon, le 08/12/2026",
          titre: "La Directrice",
          nom: "Alice MARTIN",
          fonction: "Responsable Boulangerie Lyon",
        },
      ],
    });
    const cdcOdtMod = await genererDocumentProjet(lea, "prj_portail", TypeDocumentGenere.CDC, "odt");
    const contentCdcMod = lireEntreesZip(cdcOdtMod.bytes).find((e) => e.name === "content.xml")!.content;
    expect(contentCdcMod).toContain("Alice MARTIN");
    expect(contentCdcMod).toContain("Responsable Boulangerie Lyon");
    expect(contentCdcMod).not.toContain("Zev HAMERLYNCK");
    const cdcPdfMod = await genererDocumentProjet(lea, "prj_portail", TypeDocumentGenere.CDC, "pdf");
    const texteCdcPdfMod = Buffer.from(cdcPdfMod.bytes).toString("latin1");
    expect(texteCdcPdfMod).toContain("Alice MARTIN");
    expect(texteCdcPdfMod).not.toContain("Zev HAMERLYNCK");

    // SA et Cellule peuvent télécharger la Fiche descriptive
    const ficheSA = await genererDocumentProjet(sa, "prj_portail", TypeDocumentGenere.FICHE_DESCRIPTIVE, "odt");
    expect(ficheSA.mime).toBe("application/vnd.oasis.opendocument.text");

    // Tous les 7 documents se génèrent proprement en PDF et en ODT valides
    for (const type of Object.values(TypeDocumentGenere)) {
      const pdf = await genererDocumentProjet(lea, "prj_portail", type, "pdf");
      const textePdf = Buffer.from(pdf.bytes).toString("latin1");
      expect(textePdf.startsWith("%PDF-1.4"), `${type} PDF header`).toBe(true);
      expect(textePdf.trimEnd().endsWith("%%EOF"), `${type} PDF EOF`).toBe(true);
      expect(pdf.nomFichier).toMatch(/\.pdf$/);

      const odt = await genererDocumentProjet(lea, "prj_portail", type, "odt");
      const entrees = lireEntreesZip(odt.bytes);
      expect(entrees[0]?.name, `${type} ODT mimetype first`).toBe("mimetype");
      expect(entrees[0]?.method, `${type} ODT mimetype uncompressed`).toBe(0);
      expect(entrees[0]?.content).toBe("application/vnd.oasis.opendocument.text");
      const noms = entrees.map((e) => e.name);
      expect(noms).toContain("content.xml");
      expect(noms).toContain("styles.xml");
      expect(noms).toContain("meta.xml");
      expect(noms).toContain("META-INF/manifest.xml");
      const contentXml = entrees.find((e) => e.name === "content.xml")!.content;
      expect(contentXml).toContain("PRJ-001");
      expect(odt.nomFichier).toMatch(/\.odt$/);
    }

    // Progression automatique de la Fiche descriptive
    const vuePortail = await obtenirParcoursProjet(lea, "prj_portail");
    const vueSatisfaction = await obtenirParcoursProjet(await sessionDe(repos, "usr_suiv_data"), "prj_satisfaction");
    expect(
      calculerCompletionFicheDescriptive(vuePortail.projet, vuePortail.parcours).pourcentage,
    ).toBeGreaterThan(
      calculerCompletionFicheDescriptive(vueSatisfaction.projet, vueSatisfaction.parcours).pourcentage,
    );
  });
});
