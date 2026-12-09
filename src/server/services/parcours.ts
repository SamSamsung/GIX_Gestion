import "server-only";
import {
  AvisRapportEssai,
  ORDRE_PHASES,
  Phase,
  Role,
  StatutBrancheAdmin,
  StatutBrancheEssais,
  StatutLivrable,
  StatutProjet,
  StatutTestObjectif,
  TypeDocumentGenere,
  TypeEntite,
  TypeNotification,
  autoriser,
  calculerCompletionFicheDescriptive,
  calculerSyntheseEssais,
  creerDossierParcoursInitial,
  estPointNonRetourFinancement,
  peutExercer,
  verifierCctpSoumettable,
  type Centimes,
  type ClauseCCTP,
  type ContenuCCTP,
  type CritereTestObjectif,
  type DonneesFicheDescriptive,
  type DelaiSTB,
  type ContenuCCAP,
  type ContenuRapportEssai,
  type DossierParcours,
  type Id,
  type PrioriteSTB,
  type Projet,
  type QuestionTestSubjectif,
  type ReponseTestSubjectif,
  type SyntheseEssais,
} from "@/domain";
import { ajouterJours, aujourdhuiISO } from "@/lib/dates";
import {
  construireDocumentCCAP,
  construireDocumentCCTP,
  construireDocumentCDC,
  construireDocumentFicheDescriptive,
  construireDocumentProgrammeEssai,
  construireDocumentRapportEssai,
  construireDocumentSTB,
  type ContexteDocument,
} from "@/lib/documents/templates";
import type { DocumentModele } from "@/lib/documents/types";
import { ressourceProjet } from "@/server/access/perimetre";
import { AccesRefuseError, verifierAcces, type Session } from "@/server/access/session";
import { getRepositories } from "@/server/data";
import { genererStbOds } from "@/server/documents/generer-ods";
import { genererOdt } from "@/server/documents/generer-odt";
import { genererPdf } from "@/server/documents/generer-pdf";
import { journaliser } from "./audit";
import { chargerProjet, exigerProjetModifiable, nomComplet } from "./commun";
import { RegleMetierError } from "./erreurs";
import { notifier } from "./notifications";
import { avancementPondere } from "./projet/synthese";
import {
  CATEGORIES_EVALUATION,
  calculerSyntheseFE,
  criteresPourOperateurs,
  genererTrigramme,
  type CategorieEvaluation,
  type ConfigurationPE,
  type CritereEvaluation,
  type EvaluationCellule,
  type EvolutionPE,
  type PhotoProduitPE,
  type SigleCDC,
  type SyntheseFE,
} from "@/domain";
import { construireDocumentFicheEvaluation } from "@/lib/documents/templates";
import { genererFeOds } from "../documents/generer-fe-ods";

const ROLES_CELLULE: Role[] = [Role.MEMBRE_CELLULE, Role.SUIVEUR_PROJET, Role.CHEF_CELLULE];
const PALETTE_COULEURS = ["#4f6df5", "#10b981", "#f59e0b", "#8b5cf6", "#06b6d4", "#ef4444"];

/** Récupère (ou initialise à la volée) le dossier de parcours d'un projet. */
export async function assurerDossierParcours(projet: Projet): Promise<DossierParcours> {
  const repos = getRepositories();
  const [existant] = await repos.parcours.lister({ projetId: projet.id });
  if (existant) return existant;
  return repos.parcours.creer(creerDossierParcoursInitial(projet));
}

async function notifierCellule(
  celluleId: Id,
  excluId: Id,
  type: TypeNotification,
  titre: string,
  message: string,
  lien: string,
) {
  const users = await getRepositories().utilisateurs.lister({ role: ROLES_CELLULE, celluleId, actif: true });
  for (const u of users) {
    if (u.id === excluId) continue;
    await notifier({ destinataireId: u.id, type, titre, message, lien });
  }
}

/**
 * Seul le porteur du projet (ou son créateur devenu porteur) peut modifier la STB
 * et consulter son aperçu en direct. Si un ancien projet n'a pas de `porteurId`,
 * on reconnaît l'auteur initial de la STB (`parcours.stb.soumisParId`).
 */
function estPorteurOuCreateurSTB(
  session: Session,
  projet: Projet,
  parcours: DossierParcours,
): boolean {
  if (projet.porteurId) {
    return projet.porteurId === session.utilisateur.id;
  }
  return parcours.stb.soumisParId === session.utilisateur.id;
}

export interface DroitsParcours {
  peutEditerSTB: boolean;
  peutEditerCDC: boolean;
  peutEditerCCTP: boolean;
  peutGererSA: boolean;
  peutGererEssais: boolean;
  peutRepondreSubjectif: boolean;
  peutTelechargerFicheDescriptive: boolean;
  peutEditerFicheDescriptive: boolean;
}

export interface ParcoursProjetVue {
  projet: Projet;
  parcours: DossierParcours;
  syntheseEssais: SyntheseEssais;
  syntheseFE: SyntheseFE;
  reponsesSubjectives: (ReponseTestSubjectif & { participantNom: string })[];
  completionFiche: ReturnType<typeof calculerCompletionFicheDescriptive>;
  pointNonRetour: boolean;
  contexteDoc: ContexteDocument;
  avancement: number;
  budgetConsommeCentimes: number;
  droitsParcours: DroitsParcours;
}

export async function obtenirParcoursProjet(session: Session, projetId: Id): Promise<ParcoursProjetVue> {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "projet.lire", ressourceProjet(projet));
  const repos = getRepositories();
  const res = ressourceProjet(projet);

  const parcours = await assurerDossierParcours(projet);
  const [programme, cellule, suiveur, porteur, reponses, utilisateurs, taches, lignes] = await Promise.all([
    projet.programmeId ? repos.programmes.trouverParId(projet.programmeId) : Promise.resolve(null),
    repos.cellules.trouverParId(projet.celluleId),
    repos.utilisateurs.trouverParId(projet.suiveurId),
    projet.porteurId ? repos.utilisateurs.trouverParId(projet.porteurId) : Promise.resolve(null),
    repos.reponsesTestSubjectif.lister({ projetId }, { trierPar: "soumiseLe", ordre: "desc" }),
    repos.utilisateurs.lister(),
    repos.taches.lister({ projetId }),
    repos.lignesBudget.lister({ projetId }),
  ]);

  const userMap = new Map(utilisateurs.map((u) => [u.id, nomComplet(u)]));
  const syntheseEssais = calculerSyntheseEssais(parcours.programmeEssai, reponses);
  const syntheseFE = calculerSyntheseFE(parcours.programmeEssai, reponses, userMap);
  const completionFiche = calculerCompletionFicheDescriptive(projet, parcours);
  const pointNonRetour = estPointNonRetourFinancement(parcours);
  const modifiable = projet.statut === StatutProjet.ACTIF && !projet.supprimeLe;

  return {
    projet,
    parcours,
    syntheseEssais,
    syntheseFE,
    reponsesSubjectives: reponses.map((r) => ({
      ...r,
      participantNom: userMap.get(r.participantId) ?? "Opérateur",
    })),
    completionFiche,
    pointNonRetour,
    contexteDoc: {
      projetNom: projet.nom,
      projetCode: projet.code,
      celluleId: projet.celluleId,
      celluleNom: cellule?.libelle ?? "—",
      programmeNom: programme?.nom ?? null,
      suiveurNom: nomComplet(suiveur),
      porteurNom: porteur ? nomComplet(porteur) : null,
    },
    avancement: avancementPondere(taches),
    budgetConsommeCentimes: lignes.reduce((s, l) => s + l.consomme, 0),
    droitsParcours: {
      peutEditerSTB: modifiable && estPorteurOuCreateurSTB(session, projet, parcours),
      peutEditerCDC: modifiable && autoriser(session.contexte, "projet.modifier", res).autorise,
      peutEditerCCTP:
        modifiable &&
        autoriser(session.contexte, "marche.editerCCTP", res).autorise &&
        parcours.statutAdmin !== StatutBrancheAdmin.CCTP_VALIDE &&
        parcours.statutAdmin !== StatutBrancheAdmin.CCAP_REDIGE &&
        parcours.statutAdmin !== StatutBrancheAdmin.MARCHE_DEPOSE &&
        parcours.statutAdmin !== StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE,
      peutGererSA: modifiable && autoriser(session.contexte, "marche.gererSA", res).autorise,
      peutGererEssais: modifiable && autoriser(session.contexte, "essai.gerer", res).autorise,
      peutRepondreSubjectif:
        modifiable &&
        parcours.programmeEssai.campagneSubjectiveStatut === "OUVERTE" &&
        autoriser(session.contexte, "essai.repondreSubjectif", res).autorise,
      peutTelechargerFicheDescriptive: autoriser(session.contexte, "ficheDescriptive.telecharger", res).autorise,
      peutEditerFicheDescriptive:
        modifiable &&
        autoriser(session.contexte, "projet.modifier", res).autorise &&
        autoriser(session.contexte, "ficheDescriptive.telecharger", res).autorise,
    },
  };
}

// -----------------------------------------------------------------------------
// 1. Besoin opérateur (STB) & Cahier des Charges (CDC facultatif)
// -----------------------------------------------------------------------------

export async function obtenirOptionsSTB(session: Session) {
  if (!peutExercer(session.contexte, "stb.creer")) {
    throw new AccesRefuseError("Votre rôle ne permet pas de déposer un besoin STB.");
  }
  const repos = getRepositories();
  const [cellules, programmes, modeles, membres] = await Promise.all([
    repos.cellules.lister({ actif: true }, { trierPar: "libelle" }),
    repos.programmes.lister(undefined, { trierPar: "ordre" }),
    repos.modelesProjet.lister({ actif: true }, { trierPar: "nom" }),
    repos.utilisateurs.lister({ role: ROLES_CELLULE, actif: true }, { trierPar: "nom" }),
  ]);
  const estActeurCellule =
    session.utilisateur.role === Role.MEMBRE_CELLULE ||
    session.utilisateur.role === Role.SUIVEUR_PROJET ||
    session.utilisateur.role === Role.CHEF_CELLULE;
  const cellulesAutorisees =
    estActeurCellule && session.utilisateur.celluleId
      ? cellules.filter((c) => c.id === session.utilisateur.celluleId)
      : cellules;
  return {
    cellules: cellulesAutorisees.map((c) => ({
      id: c.id,
      libelle: c.libelle,
      suiveurs: membres
        .filter((u) => u.celluleId === c.id)
        .map((u) => ({ id: u.id, nom: nomComplet(u) })),
    })),
    programmes: programmes.map((p) => ({ id: p.id, nom: p.nom })),
    modeles: modeles.map((m) => ({ id: m.id, nom: m.nom })),
    demandeurNom: nomComplet(session.utilisateur),
    peutChoisirSuiveur: peutExercer(session.contexte, "projet.changerSuiveur"),
  };
}

export interface DonneesCreationSTB {
  nom: string;
  celluleId: Id;
  programmeId?: Id | null;
  modeleId?: Id | null;
  suiveurId?: Id | null;
  dateEmission: string | null;
  delai: DelaiSTB;
  priorite: PrioriteSTB;
  budget: string;
  division: string;
  specialite: string;
  poc: string;
  casUsage: string;
  contraintes: string;
  developpementP1: string;
  developpementP2: string;
  developpementP3: string;
  divers: string;
}

export async function soumettreNouveauBesoinSTB(session: Session, d: DonneesCreationSTB): Promise<{ projetId: Id }> {
  verifierAcces(session, "stb.creer", { celluleId: d.celluleId, programmeId: d.programmeId ?? null });
  const repos = getRepositories();
  const nom = d.nom.trim();
  if (nom.length < 3) throw new RegleMetierError("Donnez un nom au projet (au moins 3 caractères).");
  if (d.division.trim().length < 2) throw new RegleMetierError("Indiquez la division concernée.");
  if (d.casUsage.trim().length < 5) {
    throw new RegleMetierError("Décrivez le cas d'usage dans la STB (au moins 5 caractères).");
  }

  const [cellule, modeles, existants, membresCellule, types] = await Promise.all([
    repos.cellules.trouverParId(d.celluleId),
    repos.modelesProjet.lister({ actif: true }, { trierPar: "nom" }),
    repos.projets.lister({ supprimeLe: null }),
    repos.utilisateurs.lister({ role: ROLES_CELLULE, celluleId: d.celluleId, actif: true }),
    repos.typesLivrable.lister(),
  ]);
  if (!cellule || !cellule.actif) throw new RegleMetierError("Choisissez une cellule active.");
  const modele = (d.modeleId ? modeles.find((m) => m.id === d.modeleId) : modeles[0]) ?? modeles[0];
  if (!modele) throw new RegleMetierError("Aucun modèle de projet actif disponible.");
  if (d.programmeId && !(await repos.programmes.trouverParId(d.programmeId))) {
    throw new RegleMetierError("Programme inconnu.");
  }
  if (existants.some((p) => (p.programmeId ?? null) === (d.programmeId ?? null) && p.nom.toLowerCase() === nom.toLowerCase())) {
    throw new RegleMetierError("Un projet porte déjà ce nom dans ce programme.");
  }

  const peutChoisirSuiveur = autoriser(session.contexte, "projet.changerSuiveur", {
    celluleId: d.celluleId,
  }).autorise;
  const suiveurDemande =
    peutChoisirSuiveur && d.suiveurId
      ? (membresCellule.find((u) => u.id === d.suiveurId) ?? null)
      : null;
  if (peutChoisirSuiveur && d.suiveurId && !suiveurDemande) {
    throw new RegleMetierError("Le suiveur doit être un membre actif de la cellule choisie.");
  }
  const peutEtreSuiveurAuto =
    (session.utilisateur.role === Role.SUIVEUR_PROJET || session.utilisateur.role === Role.CHEF_CELLULE) &&
    session.utilisateur.celluleId === d.celluleId;
  const suiveur =
    suiveurDemande ??
    (peutEtreSuiveurAuto ? session.utilisateur : null) ??
    membresCellule.find((u) => u.role === Role.SUIVEUR_PROJET) ??
    membresCellule.find((u) => u.role === Role.CHEF_CELLULE) ??
    membresCellule[0];
  if (!suiveur) throw new RegleMetierError("La cellule sélectionnée n'a aucun membre actif.");

  const numero = (await repos.projets.compter()) + 1;
  const ordre = Math.max(0, ...existants.map((p) => p.ordre)) + 1;
  const projet = await repos.projets.creer({
    programmeId: d.programmeId || null,
    modeleId: modele.id,
    code: `PRJ-${String(numero).padStart(3, "0")}`,
    nom,
    description: d.casUsage.trim(),
    suiveurId: suiveur.id,
    porteurId: session.utilisateur.id,
    celluleId: d.celluleId,
    phase: Phase.INITIALISATION,
    statut: StatutProjet.ACTIF,
    couleur: PALETTE_COULEURS[(numero - 1) % PALETTE_COULEURS.length]!,
    url: null,
    ordre,
    objectifs: d.developpementP1.trim() || d.casUsage.trim(),
    perimetre: "",
    horsPerimetre: "",
    beneficiaires: [d.division.trim(), d.specialite.trim()].filter(Boolean).join(" · "),
    hypothesesContraintes: d.contraintes.trim(),
    dateDebut: null,
    dateFin: null,
    budgetTotal: null,
    reference: null,
    checklist: {},
    derniereMeteo: null,
    derniereMeteoLe: null,
    supprimeLe: null,
    supprimeParId: null,
  });

  const jour = aujourdhuiISO();
  for (const [i, l] of modele.lotsParDefaut.entries()) {
    await repos.lots.creer({
      projetId: projet.id,
      code: l.code,
      nom: l.nom,
      description: "",
      responsableId: null,
      ordre: i + 1,
      dateDebut: null,
      dateFin: null,
      url: null,
    });
  }
  for (const j of modele.jalonsParDefaut) {
    await repos.jalons.creer({ projetId: projet.id, nom: j.nom, datePrevue: ajouterJours(jour, j.decalageJours), dateReelle: null, estCle: j.estCle });
  }
  const typeMap = new Map(types.map((t) => [t.id, t.libelle]));
  for (const ph of ORDRE_PHASES) {
    for (const typeId of modele.gates[ph].typesLivrablesRequis) {
      await repos.livrables.creer({
        projetId: projet.id,
        lotId: null,
        tacheId: null,
        typeLivrableId: typeId,
        titre: typeMap.get(typeId) ?? "Livrable",
        requisPourPhase: ph,
        statut: StatutLivrable.ATTENDU,
        responsableDepotId: suiveur.id,
        validateurId: null,
        valideLe: null,
        motifRejet: null,
      });
    }
  }

  const maintenant = new Date().toISOString();
  const initial = creerDossierParcoursInitial(projet);
  const parcours = await repos.parcours.creer({
    ...initial,
    stb: {
      soumis: true,
      soumisParId: session.utilisateur.id,
      soumisLe: maintenant,
      dateEmission: d.dateEmission || aujourdhuiISO(),
      delai: d.delai,
      priorite: d.priorite,
      budget: d.budget.trim(),
      division: d.division.trim(),
      specialite: d.specialite.trim(),
      poc: d.poc.trim() || nomComplet(session.utilisateur),
      casUsage: d.casUsage.trim(),
      contraintes: d.contraintes.trim(),
      developpementP1: d.developpementP1.trim(),
      developpementP2: d.developpementP2.trim(),
      developpementP3: d.developpementP3.trim(),
      divers: d.divers.trim(),
    },
  });

  await journaliser(session, {
    action: "projet.creer",
    entiteType: TypeEntite.PROJET,
    entiteId: projet.id,
    projet,
    apres: { code: projet.code, nom: projet.nom, source: "STB", celluleId: d.celluleId },
  });
  await journaliser(session, {
    action: "stb.soumettre",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    apres: { division: d.division.trim(), priorite: d.priorite, delai: d.delai },
  });

  await notifierCellule(
    d.celluleId,
    session.utilisateur.id,
    TypeNotification.BESOIN_STB_DEPOSE,
    `Nouveau besoin STB déposé : ${projet.nom}`,
    `${nomComplet(session.utilisateur)} (${d.division.trim()}) a soumis la STB du projet ${projet.code}.`,
    `/projets/${projet.id}/parcours`,
  );

  return { projetId: projet.id };
}

export async function enregistrerSTB(
  session: Session,
  projetId: Id,
  d: {
    dateEmission: string | null;
    delai: DelaiSTB;
    priorite: PrioriteSTB;
    budget: string;
    division: string;
    specialite: string;
    poc: string;
    casUsage: string;
    contraintes: string;
    developpementP1: string;
    developpementP2: string;
    developpementP3: string;
    divers: string;
  },
) {
  const projet = await chargerProjet(projetId);
  const res = ressourceProjet(projet);
  verifierAcces(session, "projet.lire", res);
  const parcours = await assurerDossierParcours(projet);
  if (!estPorteurOuCreateurSTB(session, projet, parcours)) {
    throw new AccesRefuseError("Seul le porteur de projet (ou le créateur du projet) peut modifier la STB.");
  }
  exigerProjetModifiable(projet);
  if (d.division.trim().length < 2) {
    throw new RegleMetierError("Indiquez la division concernée.");
  }
  if (d.casUsage.trim().length < 5) {
    throw new RegleMetierError("Décrivez le cas d'usage en au moins 5 caractères.");
  }
  const maintenant = new Date().toISOString();
  await getRepositories().parcours.modifier(parcours.id, {
    stb: {
      soumis: true,
      soumisParId: parcours.stb.soumisParId ?? session.utilisateur.id,
      soumisLe: parcours.stb.soumisLe ?? maintenant,
      dateEmission: d.dateEmission || parcours.stb.dateEmission || aujourdhuiISO(),
      delai: d.delai,
      priorite: d.priorite,
      budget: d.budget.trim(),
      division: d.division.trim(),
      specialite: d.specialite.trim(),
      poc: d.poc.trim() || nomComplet(session.utilisateur),
      casUsage: d.casUsage.trim(),
      contraintes: d.contraintes.trim(),
      developpementP1: d.developpementP1.trim(),
      developpementP2: d.developpementP2.trim(),
      developpementP3: d.developpementP3.trim(),
      divers: d.divers.trim(),
    },
  });
  await journaliser(session, {
    action: "stb.modifier",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    apres: { division: d.division.trim(), priorite: d.priorite, delai: d.delai },
  });
}

export async function enregistrerCDC(
  session: Session,
  projetId: Id,
  d: Omit<DossierParcours["cdc"], "redigeParId" | "derniereMajLe" | "signataires"> & {
    signataires?: DossierParcours["cdc"]["signataires"];
  },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "projet.modifier", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  verifierImageDataUrl(d.annexeSchemaImageDataUrl, "l'Annexe 1");
  const parcours = await assurerDossierParcours(projet);
  const signatairesPropres =
    d.signataires !== undefined
      ? d.signataires.map((s, si) => ({
          id: s.id.trim() || `sig_${si + 1}`,
          lieuDate: s.lieuDate.trim(),
          titre: s.titre.trim(),
          nom: s.nom.trim(),
          fonction: s.fonction.trim(),
        }))
      : parcours.cdc.signataires;
  await getRepositories().parcours.modifier(parcours.id, {
    cdc: {
      statut: d.statut,
      redigeParId: session.utilisateur.id,
      derniereMajLe: new Date().toISOString(),
      objet: d.objet.trim(),
      justificationBesoin: d.justificationBesoin.trim(),
      anneeNotificationMarche: d.anneeNotificationMarche.trim(),
      modifications: d.modifications.map((m) => ({
        id: m.id.trim() || `mod_${Math.random().toString(36).slice(2, 8)}`,
        indiceDate: m.indiceDate.trim(),
        descriptif: m.descriptif.trim(),
        partiesConcernees: m.partiesConcernees.trim(),
      })),
      documentsReference: d.documentsReference.trim(),
      sigles: d.sigles.map((s) => ({
        id: s.id.trim() || `sig_${Math.random().toString(36).slice(2, 8)}`,
        sigle: s.sigle.trim(),
        signification: s.signification.trim(),
      })),
      contexteBesoin: d.contexteBesoin.trim(),
      correspondants: d.correspondants.trim(),
      rubriquesExigences: d.rubriquesExigences.map((r, ri) => ({
        id: r.id.trim() || `rub_${ri + 1}`,
        titre: r.titre.trim(),
        exigences: r.exigences.map((ex, ei) => ({
          id: ex.id.trim() || `exi_${ri + 1}_${ei + 1}`,
          priorite: ex.priorite,
          description: ex.description.trim(),
        })),
      })),
      annexeSchemaDescription: d.annexeSchemaDescription.trim(),
      annexeSchemaImageDataUrl: d.annexeSchemaImageDataUrl || null,
      annexeSchemaImageNom: d.annexeSchemaImageNom ? d.annexeSchemaImageNom.trim() : null,
      annexePlanningPhases: d.annexePlanningPhases.map((p, pi) => ({
        id: p.id.trim() || `ph_${pi + 1}`,
        titre: p.titre.trim(),
        description: p.description.trim(),
      })),
      signataires: signatairesPropres,
    },
  });
  await journaliser(session, {
    action: "cdc.modifier",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { statut: parcours.cdc.statut },
    apres: { statut: d.statut },
  });
}

/**
 * Enregistre les compléments de la Fiche Descriptive Produit saisis par la cellule.
 * Les champs laissés vides restent alimentés automatiquement par les autres fiches du parcours.
 */
export async function enregistrerFicheDescriptive(
  session: Session,
  projetId: Id,
  d: Omit<DonneesFicheDescriptive, "redigeParId" | "derniereMajLe">,
) {
  const projet = await chargerProjet(projetId);
  const res = ressourceProjet(projet);
  verifierAcces(session, "projet.modifier", res);
  verifierAcces(session, "ficheDescriptive.telecharger", res);
  exigerProjetModifiable(projet);
  verifierImageDataUrl(d.photoDataUrl, "la photo du produit");
  const note = (n: number | null) => (n === null ? null : Math.max(0, Math.min(5, Math.round(n * 2) / 2)));
  const parcours = await assurerDossierParcours(projet);
  const fiche: DonneesFicheDescriptive = {
    ...d,
    ...Object.fromEntries(
      Object.entries(d).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
    ),
    photoDataUrl: d.photoDataUrl || null,
    photoNom: d.photoNom ? d.photoNom.trim() : null,
    ergonomie: { note: note(d.ergonomie.note), commentaire: d.ergonomie.commentaire.trim() },
    robustesse: { note: note(d.robustesse.note), commentaire: d.robustesse.commentaire.trim() },
    performances: { note: note(d.performances.note), commentaire: d.performances.commentaire.trim() },
    redigeParId: session.utilisateur.id,
    derniereMajLe: new Date().toISOString(),
  };
  await getRepositories().parcours.modifier(parcours.id, { ficheDescriptive: fiche });
  await journaliser(session, {
    action: "ficheDescriptive.modifier",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    apres: { statut: fiche.statut || "AUTO" },
  });
}

// -----------------------------------------------------------------------------
// 2. Branche Administrative (Marché) : CCTP ⇄ SA → CCAP → Dépôt → Acte
// -----------------------------------------------------------------------------

const idPropre = (id: string, repli: string) => id.trim() || repli;

function verifierImageDataUrl(dataUrl: string | null | undefined, libelle: string) {
  if (
    dataUrl &&
    !dataUrl.startsWith("data:image/jpeg;base64,") &&
    !dataUrl.startsWith("data:image/png;base64,")
  ) {
    throw new RegleMetierError(`Format d'image invalide pour ${libelle} (JPEG ou PNG uniquement).`);
  }
}

function normaliserClause(c: ClauseCCTP, repli: string): ClauseCCTP {
  return { id: idPropre(c.id, repli), texte: c.texte.trim(), points: c.points.trim() };
}

/** Nettoie le contenu CCTP saisi (espaces, identifiants manquants). */
function normaliserContenuCctp(d: ContenuCCTP): ContenuCCTP {
  return {
    objet: d.objet.trim(),
    justificationBesoin: d.justificationBesoin.trim(),
    anneeNotificationMarche: d.anneeNotificationMarche.trim(),
    modifications: d.modifications.map((m, i) => ({
      id: idPropre(m.id, `mod_${i + 1}`),
      indiceDate: m.indiceDate.trim(),
      descriptif: m.descriptif.trim(),
      partiesConcernees: m.partiesConcernees.trim(),
    })),
    documentsReference: d.documentsReference.trim(),
    termes: d.termes.map((x, i) => ({ id: idPropre(x.id, `ter_${i + 1}`), terme: x.terme.trim(), definition: x.definition.trim() })),
    sigles: d.sigles.map((x, i) => ({ id: idPropre(x.id, `sig_${i + 1}`), sigle: x.sigle.trim(), signification: x.signification.trim() })),
    contexteBesoin: d.contexteBesoin.trim(),
    pouvoirAdjudicateurNom: d.pouvoirAdjudicateurNom.trim(),
    pouvoirAdjudicateurAdresse: d.pouvoirAdjudicateurAdresse.trim(),
    titulaireSociete: d.titulaireSociete.trim(),
    titulaireAdresse: d.titulaireAdresse.trim(),
    correspondantAcheteur: d.correspondantAcheteur.trim(),
    correspondantTitulaire: d.correspondantTitulaire.trim(),
    rubriquesExigences: d.rubriquesExigences.map((r, ri) => ({
      id: idPropre(r.id, `rub_${ri + 1}`),
      titre: r.titre.trim(),
      exigences: r.exigences.map((ex, ei) => ({
        id: idPropre(ex.id, `exi_${ri + 1}_${ei + 1}`),
        priorite: ex.priorite,
        description: ex.description.trim(),
      })),
    })),
    postes: d.postes.map((p, pi) => ({
      id: idPropre(p.id, `poste_${pi + 1}`),
      titre: p.titre.trim(),
      echeances: p.echeances.map((e, ei) => ({
        id: idPropre(e.id, `ech_${pi + 1}_${ei + 1}`),
        echeance: e.echeance.trim(),
        activite: e.activite.trim(),
      })),
    })),
    clauseFournitureBase: d.clauseFournitureBase.trim(),
    fournitures: d.fournitures.map((f, i) => ({
      id: idPropre(f.id, `four_${i + 1}`),
      intitule: f.intitule.trim(),
      description: f.description.trim(),
    })),
    sdmaq: d.sdmaq.map((c, i) => normaliserClause(c, `sdmaq_${i + 1}`)),
    livraisonReceveur: d.livraisonReceveur.trim(),
    livraisonAdresse: d.livraisonAdresse.trim(),
    livraisonVille: d.livraisonVille.trim(),
    bordereauLivraison: normaliserClause(d.bordereauLivraison, "bordereau"),
    criteresAcceptation: normaliserClause(d.criteresAcceptation, "criteres"),
    operationsVerification: normaliserClause(d.operationsVerification, "verifications"),
    decisionsVerification: d.decisionsVerification.trim(),
    garantie: d.garantie.trim(),
    annexeSchemaDescription: d.annexeSchemaDescription.trim(),
    annexeSchemaImageDataUrl: d.annexeSchemaImageDataUrl || null,
    annexeSchemaImageNom: d.annexeSchemaImageNom ? d.annexeSchemaImageNom.trim() : null,
    annexePlanningPhases: d.annexePlanningPhases.map((p, pi) => ({
      id: idPropre(p.id, `ph_${pi + 1}`),
      titre: p.titre.trim(),
      description: p.description.trim(),
    })),
    signataires: d.signataires.map((x, i) => ({
      id: idPropre(x.id, `sig_${i + 1}`),
      lieuDate: x.lieuDate.trim(),
      titre: x.titre.trim(),
      nom: x.nom.trim(),
      fonction: x.fonction.trim(),
    })),
  };
}

export async function enregistrerCCTP(
  session: Session,
  projetId: Id,
  d: ContenuCCTP & { commentaireSoumission?: string },
  soumettreASa: boolean,
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "marche.editerCCTP", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (
    parcours.statutAdmin === StatutBrancheAdmin.CCTP_VALIDE ||
    parcours.statutAdmin === StatutBrancheAdmin.CCAP_REDIGE ||
    parcours.statutAdmin === StatutBrancheAdmin.MARCHE_DEPOSE ||
    parcours.statutAdmin === StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE
  ) {
    throw new RegleMetierError("Le CCTP a déjà été validé par la Section Administration et ne peut plus être modifié.");
  }
  verifierImageDataUrl(d.annexeSchemaImageDataUrl, "l'Annexe 1 du CCTP");
  const contenu = normaliserContenuCctp(d);

  if (soumettreASa) {
    const erreur = verifierCctpSoumettable(contenu);
    if (erreur) throw new RegleMetierError(erreur);
  }

  const maintenant = new Date().toISOString();
  const prochaineVersion = soumettreASa ? Math.max(0, parcours.cctp.version) + 1 : parcours.cctp.version;
  const historique = soumettreASa
    ? [
        ...parcours.cctp.historiqueSA,
        {
          id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          auteurId: session.utilisateur.id,
          auteurNom: nomComplet(session.utilisateur),
          date: maintenant,
          decision: "SOUMIS" as const,
          commentaire: (d.commentaireSoumission ?? "").trim() || `Version v${prochaineVersion} soumise à la Section Administration.`,
          version: prochaineVersion,
        },
      ]
    : parcours.cctp.historiqueSA;

  const nouveauStatut = soumettreASa
    ? StatutBrancheAdmin.CCTP_SOUMIS_SA
    : parcours.statutAdmin === StatutBrancheAdmin.NON_DEMARREE
      ? StatutBrancheAdmin.CCTP_BROUILLON
      : parcours.statutAdmin;

  await getRepositories().parcours.modifier(parcours.id, {
    statutAdmin: nouveauStatut,
    cctp: {
      ...contenu,
      version: prochaineVersion,
      redigeParId: session.utilisateur.id,
      soumisLe: soumettreASa ? maintenant : parcours.cctp.soumisLe,
      derniereMajLe: maintenant,
      historiqueSA: historique,
    },
  });

  await journaliser(session, {
    action: soumettreASa ? "marche.cctp.soumettre" : "marche.cctp.modifier",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { statutAdmin: parcours.statutAdmin, version: parcours.cctp.version },
    apres: { statutAdmin: nouveauStatut, version: prochaineVersion },
  });

  if (soumettreASa) {
    const admins = await getRepositories().utilisateurs.lister({ role: Role.SERVICE_ADMINISTRATIF, actif: true });
    for (const sa of admins) {
      if (sa.id === session.utilisateur.id) continue;
      await notifier({
        destinataireId: sa.id,
        type: TypeNotification.CCTP_A_RELIRE,
        titre: `CCTP v${prochaineVersion} à relire : ${projet.nom}`,
        message: `${nomComplet(session.utilisateur)} a soumis le CCTP du projet ${projet.code} pour validation administrative.`,
        lien: `/projets/${projet.id}/marche`,
      });
    }
  }
}

export async function relireCCTPParSA(
  session: Session,
  projetId: Id,
  decision: "MODIFICATIONS_DEMANDEES" | "VALIDE",
  commentaire: string,
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "marche.gererSA", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (parcours.statutAdmin !== StatutBrancheAdmin.CCTP_SOUMIS_SA) {
    throw new RegleMetierError("Aucun CCTP n'est actuellement soumis pour relecture par la Section Administration.");
  }
  const texte = commentaire.trim();
  if (decision === "MODIFICATIONS_DEMANDEES" && texte.length < 10) {
    throw new RegleMetierError("Précisez les modifications attendues pour la cellule (au moins 10 caractères).");
  }

  const maintenant = new Date().toISOString();
  const nouveauStatut =
    decision === "VALIDE" ? StatutBrancheAdmin.CCTP_VALIDE : StatutBrancheAdmin.CCTP_MODIFICATIONS_DEMANDEES;

  await getRepositories().parcours.modifier(parcours.id, {
    statutAdmin: nouveauStatut,
    cctp: {
      ...parcours.cctp,
      historiqueSA: [
        ...parcours.cctp.historiqueSA,
        {
          id: `hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          auteurId: session.utilisateur.id,
          auteurNom: nomComplet(session.utilisateur),
          date: maintenant,
          decision,
          commentaire: texte || "CCTP validé sans réserve par la Section Administration.",
          version: parcours.cctp.version,
        },
      ],
    },
  });

  await journaliser(session, {
    action: "marche.cctp.relire",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { statutAdmin: parcours.statutAdmin },
    apres: { statutAdmin: nouveauStatut, decision, commentaire: texte },
  });

  await notifierCellule(
    projet.celluleId,
    session.utilisateur.id,
    decision === "VALIDE" ? TypeNotification.CCTP_VALIDE : TypeNotification.CCTP_MODIFICATIONS,
    decision === "VALIDE"
      ? `CCTP v${parcours.cctp.version} validé par la SA : ${projet.nom}`
      : `Modifications demandées sur le CCTP : ${projet.nom}`,
    decision === "VALIDE"
      ? `La Section Administration a validé le CCTP de ${projet.code} et peut rédiger le CCAP.`
      : `${nomComplet(session.utilisateur)} : ${texte}`,
    `/projets/${projet.id}/marche`,
  );
}

export async function enregistrerCCAPParSA(
  session: Session,
  projetId: Id,
  d: {
    clausesAdministratives: string;
    penalitesRetard: string;
    modalitesPaiement: string;
    garantiesAssurances: string;
    redaction?: ContenuCCAP;
  },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "marche.gererSA", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (
    parcours.statutAdmin !== StatutBrancheAdmin.CCTP_VALIDE &&
    parcours.statutAdmin !== StatutBrancheAdmin.CCAP_REDIGE
  ) {
    throw new RegleMetierError("Le CCTP doit d'abord être validé par la SA avant de rédiger le CCAP.");
  }
  if (!d.redaction && d.clausesAdministratives.trim().length < 10) {
    throw new RegleMetierError("Renseignez les clauses administratives du CCAP (au moins 10 caractères).");
  }

  await getRepositories().parcours.modifier(parcours.id, {
    statutAdmin: StatutBrancheAdmin.CCAP_REDIGE,
    ccap: {
      redigeParId: session.utilisateur.id,
      redigeLe: new Date().toISOString(),
      clausesAdministratives: d.clausesAdministratives.trim(),
      penalitesRetard: d.penalitesRetard.trim(),
      modalitesPaiement: d.modalitesPaiement.trim(),
      garantiesAssurances: d.garantiesAssurances.trim(),
      redaction: d.redaction ?? parcours.ccap.redaction,
    },
  });

  await journaliser(session, {
    action: "marche.ccap.enregistrer",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { statutAdmin: parcours.statutAdmin },
    apres: { statutAdmin: StatutBrancheAdmin.CCAP_REDIGE },
  });
}

export async function validerDepotMarcheParSA(
  session: Session,
  projetId: Id,
  d: { referenceMarche: string; dateDepot: string },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "marche.gererSA", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (
    parcours.statutAdmin !== StatutBrancheAdmin.CCAP_REDIGE &&
    parcours.statutAdmin !== StatutBrancheAdmin.MARCHE_DEPOSE
  ) {
    throw new RegleMetierError("Le CCAP doit être rédigé avant de valider le dépôt du marché.");
  }
  if (d.referenceMarche.trim().length < 2 || !d.dateDepot) {
    throw new RegleMetierError("Indiquez la référence du marché et la date de dépôt sur votre logiciel.");
  }

  await getRepositories().parcours.modifier(parcours.id, {
    statutAdmin: StatutBrancheAdmin.MARCHE_DEPOSE,
    marche: {
      ...parcours.marche,
      depotValide: true,
      referenceMarche: d.referenceMarche.trim(),
      dateDepot: d.dateDepot,
      valideParId: session.utilisateur.id,
    },
  });

  await journaliser(session, {
    action: "marche.depot.valider",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { statutAdmin: parcours.statutAdmin },
    apres: { statutAdmin: StatutBrancheAdmin.MARCHE_DEPOSE, referenceMarche: d.referenceMarche.trim() },
  });

  if (projet.suiveurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.suiveurId,
      type: TypeNotification.DEMANDE_TRAITEE,
      titre: `Marché déposé (${d.referenceMarche.trim()}) : ${projet.nom}`,
      message: `La Section Administration a validé le dépôt du marché pour ${projet.code}. En attente du CCAP signé.`,
      lien: `/projets/${projet.id}/marche`,
    });
  }
}

export async function deposerCCAPSigneParSA(
  session: Session,
  projetId: Id,
  d: {
    ccapSigneNomFichier: string;
    dateSignatureActe: string;
    montantEngageCentimes: Centimes | null;
    commentaireActe: string;
  },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "marche.gererSA", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (parcours.statutAdmin !== StatutBrancheAdmin.MARCHE_DEPOSE) {
    throw new RegleMetierError("Le dépôt du marché doit être validé avant le dépôt du CCAP signé.");
  }
  if (!d.ccapSigneNomFichier.trim() || !d.dateSignatureActe) {
    throw new RegleMetierError("Renseignez le fichier du CCAP signé et la date de signature.");
  }

  const maintenant = new Date().toISOString();
  const montant = d.montantEngageCentimes ?? parcours.marche.montantEngageCentimes ?? projet.budgetTotal;
  await getRepositories().parcours.modifier(parcours.id, {
    statutAdmin: StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE,
    marche: {
      ...parcours.marche,
      acteEngagementSigne: true,
      ccapSigneNomFichier: d.ccapSigneNomFichier.trim(),
      dateSignatureActe: d.dateSignatureActe,
      montantEngageCentimes: montant,
      signeDeposeParId: session.utilisateur.id,
      signeDeposeLe: maintenant,
      commentaireActe: d.commentaireActe.trim(),
    },
  });

  await journaliser(session, {
    action: "marche.acteEngagement.signer",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { statutAdmin: parcours.statutAdmin, acteEngagementSigne: false },
    apres: {
      statutAdmin: StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE,
      acteEngagementSigne: true,
      ccapSigneNomFichier: d.ccapSigneNomFichier.trim(),
      montantEngageCentimes: montant,
    },
  });

  await notifierCellule(
    projet.celluleId,
    session.utilisateur.id,
    TypeNotification.ACTE_ENGAGEMENT_SIGNE,
    `Acte d'engagement signé : ${projet.nom}`,
    `Le CCAP signé a été déposé par la SA (${d.ccapSigneNomFichier.trim()}). Point de non-retour sur le financement atteint.`,
    `/projets/${projet.id}/marche`,
  );
}

export async function listerDossiersMarchesSA(session: Session) {
  if (!peutExercer(session.contexte, "marche.gererSA")) {
    throw new AccesRefuseError("Votre rôle ne permet pas d'accéder aux dossiers de marché.");
  }
  const repos = getRepositories();
  const [projets, tousParcours, cellules] = await Promise.all([
    repos.projets.lister({ supprimeLe: null }, { trierPar: "code" }),
    repos.parcours.lister(),
    repos.cellules.lister(),
  ]);
  const parMap = new Map(tousParcours.map((p) => [p.projetId, p]));
  const celMap = new Map(cellules.map((c) => [c.id, c.libelle]));

  const dossiers = projets.map((p) => {
    const parc = parMap.get(p.id);
    const statutAdmin = parc?.statutAdmin ?? StatutBrancheAdmin.NON_DEMARREE;
    return {
      projetId: p.id,
      code: p.code,
      nom: p.nom,
      cellule: celMap.get(p.celluleId) ?? "—",
      statutAdmin,
      versionCCTP: parc?.cctp.version ?? 0,
      referenceMarche: parc?.marche.referenceMarche ?? "",
      acteEngagementSigne: parc ? estPointNonRetourFinancement(parc) : false,
    };
  });

  return {
    dossiers,
    compteurs: {
      cctpARelire: dossiers.filter((d) => d.statutAdmin === StatutBrancheAdmin.CCTP_SOUMIS_SA).length,
      ccapARediger: dossiers.filter((d) => d.statutAdmin === StatutBrancheAdmin.CCTP_VALIDE).length,
      marcheADeposer: dossiers.filter((d) => d.statutAdmin === StatutBrancheAdmin.CCAP_REDIGE).length,
      ccapASigner: dossiers.filter((d) => d.statutAdmin === StatutBrancheAdmin.MARCHE_DEPOSE).length,
      actesSignes: dossiers.filter((d) => d.acteEngagementSigne).length,
    },
  };
}

// -----------------------------------------------------------------------------
// 3. Branche Essais : Programme → Tests objectifs & subjectifs → Rapport
// -----------------------------------------------------------------------------

export async function enregistrerProgrammeEssai(
  session: Session,
  projetId: Id,
  d: {
    auteur?: string;
    numeroDocument?: string;
    titreEvaluation?: string;
    nomProduit?: string;
    fabricant?: string;
    referencesProduit?: string;
    versionTestee?: string;
    dateEssais?: string;
    testeurs?: string;
    evolutions?: EvolutionPE[];
    photos?: PhotoProduitPE[];
    destinatairesExternes?: string;
    destinatairesInternes?: string;
    referencesDoc?: string;
    abreviations?: SigleCDC[];
    contexteGeneral?: string;
    descriptionMateriel?: string;
    configurations?: ConfigurationPE[];
    objectifGeneral?: string;
    protocole?: string;
    conditionsEssai?: string;
    criteres?: {
      id?: Id;
      categorie: CategorieEvaluation;
      intitule: string;
      methodologie?: string;
      configuration?: string;
      mesures?: string;
      materielNecessaire?: string;
    }[];
    objectifsCalendaires?: string;
    contraintesChronologiques?: string;
    conventionPreuve?: string;
    annexesTexte?: string;
    testsObjectifs?: { id?: Id; code: string; intitule: string; methode: string; cibleAttendue: string }[];
    questionsSubjectives?: QuestionTestSubjectif[];
  },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.gerer", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);
  const prev = parcours.programmeEssai;

  const objectifGeneral = (d.objectifGeneral ?? prev.objectifGeneral).trim();
  const titreEvaluation = (d.titreEvaluation ?? prev.titreEvaluation ?? "").trim();

  const criteres: CritereEvaluation[] =
    d.criteres !== undefined
      ? d.criteres
          .filter((c) => c.intitule.trim().length > 0)
          .map((c, i) => ({
            id: c.id?.trim() || `crit_${Date.now()}_${i}`,
            categorie: c.categorie,
            intitule: c.intitule.trim(),
            methodologie: (c.methodologie ?? "").trim(),
            configuration: (c.configuration ?? "").trim(),
            mesures: (c.mesures ?? "").trim(),
            materielNecessaire: (c.materielNecessaire ?? "").trim(),
          }))
      : (prev.criteres ?? []);

  if (
    criteres.length === 0 &&
    objectifGeneral.length < 5 &&
    (d.titreEvaluation === undefined || d.titreEvaluation.trim().length < 3)
  ) {
    throw new RegleMetierError(
      "Renseignez l'intitulé du programme, l'objectif général ou au moins un critère d'évaluation.",
    );
  }

  let photos: PhotoProduitPE[] = prev.photos ?? [];
  if (d.photos !== undefined) {
    if (d.photos.length > 6) {
      throw new RegleMetierError("Maximum 6 photos produit autorisées dans le Programme d'Évaluation.");
    }
    const valides: PhotoProduitPE[] = d.photos.map((p, i) => {
      const okFormat =
        p.dataUrl.startsWith("data:image/jpeg;base64,") || p.dataUrl.startsWith("data:image/png;base64,");
      if (!okFormat || p.dataUrl.length > 2_500_000) {
        throw new RegleMetierError("Photo invalide : utilisez une image JPEG ou PNG (2,5 Mo maximum).");
      }
      return {
        id: p.id?.trim() || `ph_${Date.now()}_${i}`,
        nom: p.nom.trim() || `photo-${i + 1}.jpg`,
        dataUrl: p.dataUrl,
        legende: p.legende.trim(),
        principale: Boolean(p.principale),
      };
    });
    let aPrincipale = false;
    photos = valides.map((p) => {
      if (p.principale && !aPrincipale) {
        aPrincipale = true;
        return p;
      }
      return { ...p, principale: false };
    });
    if (!aPrincipale && photos.length > 0) {
      photos[0] = { ...photos[0]!, principale: true };
    }
  }

  const existants = new Map(prev.testsObjectifs.map((t) => [t.id, t]));
  const tests: CritereTestObjectif[] =
    d.testsObjectifs !== undefined
      ? d.testsObjectifs
          .filter((t) => t.intitule.trim().length > 0)
          .map((t, i) => {
            const pOld = t.id ? existants.get(t.id) : undefined;
            return {
              id: pOld?.id ?? `to_${Date.now()}_${i}`,
              code: t.code.trim() || `OBJ-${String(i + 1).padStart(2, "0")}`,
              intitule: t.intitule.trim(),
              methode: t.methode.trim(),
              cibleAttendue: t.cibleAttendue.trim(),
              resultatMesure: pOld?.resultatMesure ?? "",
              statut: pOld?.statut ?? StatutTestObjectif.NON_TESTE,
              commentaire: pOld?.commentaire ?? "",
              testeParId: pOld?.testeParId ?? null,
              testeLe: pOld?.testeLe ?? null,
            };
          })
      : prev.testsObjectifs;

  const questionsFiltrees = d.questionsSubjectives?.filter((q) => q.intitule.trim().length > 0);
  const questions =
    questionsFiltrees && questionsFiltrees.length > 0 ? questionsFiltrees : prev.questionsSubjectives;

  // Nettoyer les notes/observations de critères supprimés dans l'évaluation cellule
  const idsCriteres = new Set(criteres.map((c) => c.id));
  const prevEvalCellule: EvaluationCellule = prev.evaluationCellule ?? {
    notes: {},
    observations: {},
    remarquesParCategorie: {},
    trigramme: "CEL",
    modifieParId: null,
    modifieLe: null,
  };
  const notesCelluleNettoyees: Record<Id, number> = {};
  for (const [k, v] of Object.entries(prevEvalCellule.notes ?? {})) {
    if (idsCriteres.has(k)) notesCelluleNettoyees[k] = v;
  }
  const obsCelluleNettoyees: Record<Id, string> = {};
  for (const [k, v] of Object.entries(prevEvalCellule.observations ?? {})) {
    if (idsCriteres.has(k)) obsCelluleNettoyees[k] = v;
  }

  const evolutions: EvolutionPE[] =
    d.evolutions !== undefined
      ? d.evolutions
          .filter((e) => e.edition.trim() || e.date.trim() || e.nature.trim())
          .map((e, i) => ({
            id: e.id?.trim() || `ev_${Date.now()}_${i}`,
            edition: e.edition.trim(),
            date: e.date.trim(),
            nature: e.nature.trim(),
          }))
      : (prev.evolutions ?? []);

  const abreviations: SigleCDC[] =
    d.abreviations !== undefined
      ? d.abreviations
          .filter((a) => a.sigle.trim() || a.signification.trim())
          .map((a, i) => ({
            id: a.id?.trim() || `abr_${Date.now()}_${i}`,
            sigle: a.sigle.trim(),
            signification: a.signification.trim(),
          }))
      : (prev.abreviations ?? []);

  const configurations: ConfigurationPE[] =
    d.configurations !== undefined
      ? d.configurations
          .filter((c) => c.numero.trim() || c.produit.trim() || c.nom.trim())
          .map((c, i) => ({
            id: c.id?.trim() || `cfg_${Date.now()}_${i}`,
            numero: c.numero.trim(),
            produit: c.produit.trim(),
            nom: c.nom.trim(),
          }))
      : (prev.configurations ?? []);

  const nouveauStatut =
    parcours.statutEssais === StatutBrancheEssais.NON_DEMARREE
      ? StatutBrancheEssais.PROGRAMME_REDIGE
      : parcours.statutEssais;

  await getRepositories().parcours.modifier(parcours.id, {
    statutEssais: nouveauStatut,
    programmeEssai: {
      ...prev,
      redigeParId: session.utilisateur.id,
      redigeLe: new Date().toISOString(),
      auteur: d.auteur !== undefined ? d.auteur.trim() : prev.auteur,
      numeroDocument: d.numeroDocument !== undefined ? d.numeroDocument.trim() : prev.numeroDocument,
      titreEvaluation,
      nomProduit: d.nomProduit !== undefined ? d.nomProduit.trim() : prev.nomProduit,
      fabricant: d.fabricant !== undefined ? d.fabricant.trim() : prev.fabricant,
      referencesProduit:
        d.referencesProduit !== undefined ? d.referencesProduit.trim() : prev.referencesProduit,
      versionTestee: d.versionTestee !== undefined ? d.versionTestee.trim() : prev.versionTestee,
      dateEssais: d.dateEssais !== undefined ? d.dateEssais.trim() : prev.dateEssais,
      testeurs: d.testeurs !== undefined ? d.testeurs.trim() : prev.testeurs,
      evolutions,
      photos,
      destinatairesExternes:
        d.destinatairesExternes !== undefined ? d.destinatairesExternes.trim() : prev.destinatairesExternes,
      destinatairesInternes:
        d.destinatairesInternes !== undefined ? d.destinatairesInternes.trim() : prev.destinatairesInternes,
      referencesDoc: d.referencesDoc !== undefined ? d.referencesDoc.trim() : prev.referencesDoc,
      abreviations,
      contexteGeneral: d.contexteGeneral !== undefined ? d.contexteGeneral.trim() : prev.contexteGeneral,
      descriptionMateriel:
        d.descriptionMateriel !== undefined ? d.descriptionMateriel.trim() : prev.descriptionMateriel,
      configurations,
      objectifGeneral,
      protocole: d.protocole !== undefined ? d.protocole.trim() : prev.protocole,
      conditionsEssai: d.conditionsEssai !== undefined ? d.conditionsEssai.trim() : prev.conditionsEssai,
      criteres,
      objectifsCalendaires:
        d.objectifsCalendaires !== undefined ? d.objectifsCalendaires.trim() : prev.objectifsCalendaires,
      contraintesChronologiques:
        d.contraintesChronologiques !== undefined
          ? d.contraintesChronologiques.trim()
          : prev.contraintesChronologiques,
      conventionPreuve: d.conventionPreuve !== undefined ? d.conventionPreuve.trim() : prev.conventionPreuve,
      annexesTexte: d.annexesTexte !== undefined ? d.annexesTexte.trim() : prev.annexesTexte,
      testsObjectifs: tests,
      questionsSubjectives: questions,
      evaluationCellule: {
        ...prevEvalCellule,
        notes: notesCelluleNettoyees,
        observations: obsCelluleNettoyees,
      },
    },
  });

  await journaliser(session, {
    action: "essai.programme.enregistrer",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { statutEssais: parcours.statutEssais },
    apres: {
      statutEssais: nouveauStatut,
      criteres: criteres.length,
      photos: photos.length,
      testsObjectifs: tests.length,
    },
  });
}

export async function mettreAJourTestObjectif(
  session: Session,
  projetId: Id,
  testId: Id,
  d: { statut: StatutTestObjectif; resultatMesure: string; commentaire: string },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.gerer", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  const cible = parcours.programmeEssai.testsObjectifs.find((t) => t.id === testId);
  if (!cible) throw new RegleMetierError("Test objectif introuvable.");

  const tests = parcours.programmeEssai.testsObjectifs.map((t) =>
    t.id === testId
      ? {
          ...t,
          statut: d.statut,
          resultatMesure: d.resultatMesure.trim(),
          commentaire: d.commentaire.trim(),
          testeParId: session.utilisateur.id,
          testeLe: new Date().toISOString(),
        }
      : t,
  );
  const nouveauStatut =
    parcours.statutEssais === StatutBrancheEssais.RAPPORT_FINALISE
      ? StatutBrancheEssais.RAPPORT_FINALISE
      : StatutBrancheEssais.ESSAIS_EN_COURS;

  await getRepositories().parcours.modifier(parcours.id, {
    statutEssais: nouveauStatut,
    programmeEssai: { ...parcours.programmeEssai, testsObjectifs: tests },
  });

  await journaliser(session, {
    action: "essai.objectif.mettreAJour",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { code: cible.code, statut: cible.statut },
    apres: { code: cible.code, statut: d.statut, resultatMesure: d.resultatMesure.trim() },
  });
}

export async function ouvrirCampagneTestsSubjectifs(session: Session, projetId: Id) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.gerer", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (parcours.programmeEssai.criteres.length === 0 && parcours.programmeEssai.questionsSubjectives.length === 0) {
    throw new RegleMetierError(
      "Définissez au moins un critère dans le Programme d'Évaluation (PE) avant d'ouvrir la campagne.",
    );
  }

  const maintenant = new Date().toISOString();
  const nouveauStatut =
    parcours.statutEssais === StatutBrancheEssais.RAPPORT_FINALISE
      ? StatutBrancheEssais.RAPPORT_FINALISE
      : StatutBrancheEssais.ESSAIS_EN_COURS;

  await getRepositories().parcours.modifier(parcours.id, {
    statutEssais: nouveauStatut,
    programmeEssai: {
      ...parcours.programmeEssai,
      campagneSubjectiveStatut: "OUVERTE",
      campagneOuverteLe: maintenant,
    },
  });

  await journaliser(session, {
    action: "essai.campagneSubjective.ouvrir",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    apres: { campagneSubjectiveStatut: "OUVERTE" },
  });

  // Notifie TOUS les opérateurs actifs (et pas uniquement le porteur du projet).
  const operateurs = await getRepositories().utilisateurs.lister({ role: Role.PORTEUR_PROJET, actif: true });
  for (const op of operateurs) {
    if (op.id === session.utilisateur.id) continue;
    await notifier({
      destinataireId: op.id,
      type: TypeNotification.TEST_SUBJECTIF_A_REPONDRE,
      titre: `Tests à compléter : ${projet.nom}`,
      message: `La cellule invite les opérateurs à évaluer ${projet.code} (${projet.nom}).`,
      lien: `/essais/${projet.id}`,
    });
  }
}

export async function cloturerCampagneTestsSubjectifs(session: Session, projetId: Id) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.gerer", ressourceProjet(projet));
  const parcours = await assurerDossierParcours(projet);

  await getRepositories().parcours.modifier(parcours.id, {
    programmeEssai: {
      ...parcours.programmeEssai,
      campagneSubjectiveStatut: "CLOTUREE",
    },
  });

  await journaliser(session, {
    action: "essai.campagneSubjective.cloturer",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    apres: { campagneSubjectiveStatut: "CLOTUREE" },
  });
}

export async function listerTestsCellule(session: Session) {
  if (!peutExercer(session.contexte, "essai.gerer")) {
    throw new AccesRefuseError("Votre rôle ne permet pas d'accéder aux évaluations de la cellule.");
  }
  const repos = getRepositories();
  const [projets, tousParcours, cellules, reponses, utilisateurs] = await Promise.all([
    repos.projets.lister({ supprimeLe: null }, { trierPar: "code" }),
    repos.parcours.lister(),
    repos.cellules.lister(),
    repos.reponsesTestSubjectif.lister(),
    repos.utilisateurs.lister(),
  ]);
  const parMap = new Map(tousParcours.map((p) => [p.projetId, p]));
  const celMap = new Map(cellules.map((c) => [c.id, c.libelle]));
  const userMap = new Map(utilisateurs.map((u) => [u.id, nomComplet(u)]));
  const repParProjet = new Map<Id, ReponseTestSubjectif[]>();
  for (const r of reponses) {
    const arr = repParProjet.get(r.projetId) ?? [];
    arr.push(r);
    repParProjet.set(r.projetId, arr);
  }

  return projets.flatMap((p) => {
    if (!autoriser(session.contexte, "essai.gerer", ressourceProjet(p)).autorise) return [];
    const parc = parMap.get(p.id);
    const pe = parc?.programmeEssai ?? null;
    const reps = repParProjet.get(p.id) ?? [];
    const syntheseFE = pe ? calculerSyntheseFE(pe, reps, userMap) : null;
    const split = pe ? criteresPourOperateurs(pe) : { dejaEvaluesCellule: [], aEvaluerOperateurs: [] };
    return [
      {
        projetId: p.id,
        projetCode: p.code,
        projetNom: p.nom,
        projetStatut: p.statut,
        celluleNom: celMap.get(p.celluleId) ?? "—",
        nomProduit: pe?.nomProduit || p.nom,
        statutEssais: parc?.statutEssais ?? StatutBrancheEssais.NON_DEMARREE,
        statutCampagne: pe?.campagneSubjectiveStatut ?? ("NON_OUVERTE" as const),
        nbCriteres: pe?.criteres.length ?? 0,
        nbCriteresEvaluesCellule: split.dejaEvaluesCellule.length,
        nbCriteresRestantsOperateurs: split.aEvaluerOperateurs.length,
        nbRepondantsOperateurs: reps.length,
        moyenneGenerale: syntheseFE?.moyenneGenerale ?? null,
      },
    ];
  });
}

export async function obtenirEvaluationCellule(session: Session, projetId: Id) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.gerer", ressourceProjet(projet));
  const repos = getRepositories();
  const parcours = await assurerDossierParcours(projet);
  const [cellule, suiveur, reponses, utilisateurs] = await Promise.all([
    repos.cellules.trouverParId(projet.celluleId),
    repos.utilisateurs.trouverParId(projet.suiveurId),
    repos.reponsesTestSubjectif.lister({ projetId }),
    repos.utilisateurs.lister(),
  ]);
  const nomsParticipants = new Map(utilisateurs.map((u) => [u.id, nomComplet(u)]));
  const syntheseFE = calculerSyntheseFE(parcours.programmeEssai, reponses, nomsParticipants);
  const modifiable = (() => {
    try {
      exigerProjetModifiable(projet);
      return true;
    } catch {
      return false;
    }
  })();

  return {
    projet: { id: projet.id, code: projet.code, nom: projet.nom, statut: projet.statut },
    celluleId: projet.celluleId,
    celluleNom: cellule?.libelle ?? "—",
    suiveurNom: nomComplet(suiveur),
    modifiable,
    statutEssais: parcours.statutEssais,
    statutCampagne: parcours.programmeEssai.campagneSubjectiveStatut,
    nomProduit: parcours.programmeEssai.nomProduit || projet.nom,
    objectifGeneral: parcours.programmeEssai.objectifGeneral,
    criteres: parcours.programmeEssai.criteres,
    evaluationCellule: parcours.programmeEssai.evaluationCellule,
    trigrammeDefaut:
      parcours.programmeEssai.evaluationCellule?.trigramme || genererTrigramme(nomComplet(session.utilisateur)),
    syntheseFE,
  };
}

export async function enregistrerEvaluationCellule(
  session: Session,
  projetId: Id,
  d: {
    trigramme?: string;
    notes: Record<Id, number | null>;
    observations?: Record<Id, string>;
    remarquesParCategorie?: Partial<Record<CategorieEvaluation, string>>;
  },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.gerer", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  const criteres = parcours.programmeEssai.criteres;
  if (criteres.length === 0) {
    throw new RegleMetierError("Définissez d'abord des critères dans le Programme d'Évaluation (PE).");
  }

  const critIds = new Set(criteres.map((c) => c.id));
  const notesPropres: Record<Id, number> = {};
  for (const [id, val] of Object.entries(d.notes ?? {})) {
    if (!critIds.has(id) || val === null || val === undefined) continue;
    if (typeof val !== "number" || !Number.isInteger(val) || val < 1 || val > 5) {
      throw new RegleMetierError("Les notes cellule doivent être des entiers compris entre 1 et 5.");
    }
    notesPropres[id] = val;
  }

  const observationsPropres: Record<Id, string> = {};
  for (const [id, obs] of Object.entries(d.observations ?? {})) {
    if (!critIds.has(id) || typeof obs !== "string") continue;
    const propres = obs.trim();
    if (propres) observationsPropres[id] = propres;
  }

  const remarquesPropres: Partial<Record<CategorieEvaluation, string>> = {};
  for (const cat of CATEGORIES_EVALUATION) {
    const val = d.remarquesParCategorie?.[cat.id];
    if (typeof val === "string" && val.trim()) {
      remarquesPropres[cat.id] = val.trim();
    }
  }

  const trigramme = (d.trigramme?.trim() || genererTrigramme(nomComplet(session.utilisateur)))
    .toUpperCase()
    .slice(0, 6);

  const evaluationCellule: EvaluationCellule = {
    trigramme,
    modifieParId: session.utilisateur.id,
    notes: notesPropres,
    observations: observationsPropres,
    remarquesParCategorie: remarquesPropres,
    modifieLe: new Date().toISOString(),
  };

  const nouveauStatut =
    parcours.statutEssais === StatutBrancheEssais.NON_DEMARREE ||
    parcours.statutEssais === StatutBrancheEssais.PROGRAMME_REDIGE
      ? StatutBrancheEssais.ESSAIS_EN_COURS
      : parcours.statutEssais;

  await getRepositories().parcours.modifier(parcours.id, {
    statutEssais: nouveauStatut,
    programmeEssai: {
      ...parcours.programmeEssai,
      evaluationCellule,
    },
  });

  await journaliser(session, {
    action: "essai.cellule.evaluer",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    apres: {
      evaluateur: nomComplet(session.utilisateur),
      trigramme,
      nbCriteresNotes: Object.keys(notesPropres).length,
    },
  });
}

export async function listerCampagnesSubjectivesPourParticipant(session: Session) {
  if (!peutExercer(session.contexte, "essai.repondreSubjectif")) {
    throw new AccesRefuseError("Votre rôle ne permet pas de participer aux tests opérateurs.");
  }
  const repos = getRepositories();
  const [projets, tousParcours, mesReponses, cellules] = await Promise.all([
    repos.projets.lister({ supprimeLe: null }, { trierPar: "code" }),
    repos.parcours.lister(),
    repos.reponsesTestSubjectif.lister({ participantId: session.utilisateur.id }),
    repos.cellules.lister(),
  ]);
  const parMap = new Map(tousParcours.map((p) => [p.projetId, p]));
  const repMap = new Map(mesReponses.map((r) => [r.projetId, r]));
  const celMap = new Map(cellules.map((c) => [c.id, c.libelle]));

  return projets.flatMap((p) => {
    const parc = parMap.get(p.id);
    if (!parc) return [];
    const st = parc.programmeEssai.campagneSubjectiveStatut;
    const maRep = repMap.get(p.id);
    if (st !== "OUVERTE" && !maRep) return [];
    const syntheseObjectifs = calculerSyntheseEssais(parc.programmeEssai, []).objectifs;
    const split = criteresPourOperateurs(parc.programmeEssai);
    const utiliseCriteresFE = parc.programmeEssai.criteres.length > 0;
    return [
      {
        projetId: p.id,
        projetCode: p.code,
        projetNom: p.nom,
        celluleNom: celMap.get(p.celluleId) ?? "—",
        objectifGeneral: parc.programmeEssai.objectifGeneral,
        conditionsEssai: parc.programmeEssai.conditionsEssai,
        statutCampagne: st,
        nbQuestions: utiliseCriteresFE
          ? split.aEvaluerOperateurs.length
          : parc.programmeEssai.questionsSubjectives.length,
        utiliseCriteresFE,
        nbCriteresTotal: parc.programmeEssai.criteres.length,
        nbCriteresOperateur: split.aEvaluerOperateurs.length,
        nbCriteresCellule: split.dejaEvaluesCellule.length,
        dejaRepondu: !!maRep,
        maReponseDate: maRep?.soumiseLe ?? null,
        syntheseObjectifs,
      },
    ];
  });
}

export async function obtenirCampagneSubjective(session: Session, projetId: Id) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.repondreSubjectif", ressourceProjet(projet));
  const repos = getRepositories();
  const parcours = await assurerDossierParcours(projet);
  const [cellule, suiveur, reponses] = await Promise.all([
    repos.cellules.trouverParId(projet.celluleId),
    repos.utilisateurs.trouverParId(projet.suiveurId),
    repos.reponsesTestSubjectif.lister({ projetId, participantId: session.utilisateur.id }),
  ]);

  const split = criteresPourOperateurs(parcours.programmeEssai);

  return {
    projet: { id: projet.id, code: projet.code, nom: projet.nom, statut: projet.statut },
    celluleNom: cellule?.libelle ?? "—",
    suiveurNom: nomComplet(suiveur),
    statutCampagne: parcours.programmeEssai.campagneSubjectiveStatut,
    nomProduit: parcours.programmeEssai.nomProduit || projet.nom,
    objectifGeneral: parcours.programmeEssai.objectifGeneral,
    protocole: parcours.programmeEssai.protocole,
    conditionsEssai: parcours.programmeEssai.conditionsEssai,
    testsObjectifs: parcours.programmeEssai.testsObjectifs,
    syntheseObjectifs: calculerSyntheseEssais(parcours.programmeEssai, []).objectifs,
    questions: parcours.programmeEssai.questionsSubjectives,
    criteres: parcours.programmeEssai.criteres,
    criteresCellule: split.dejaEvaluesCellule,
    criteresOperateur: split.aEvaluerOperateurs,
    evaluationCellule: parcours.programmeEssai.evaluationCellule,
    trigrammeDefaut: genererTrigramme(nomComplet(session.utilisateur)),
    maReponse: reponses[0] ?? null,
  };
}

export async function soumettreReponseTestSubjectif(
  session: Session,
  projetId: Id,
  d: {
    notes: Record<Id, number>;
    observations?: Record<Id, string>;
    remarquesParCategorie?: Partial<Record<CategorieEvaluation, string>>;
    trigramme?: string;
    avisGeneral: string;
    pointsPositifs: string;
    pointsNegatifs: string;
    recommande: boolean;
  },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.repondreSubjectif", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (parcours.programmeEssai.campagneSubjectiveStatut !== "OUVERTE") {
    throw new RegleMetierError("La campagne d'évaluation n'est pas ouverte pour ce projet.");
  }

  const utiliseFE = parcours.programmeEssai.criteres.length > 0;
  const notesPropres: Record<Id, number> = {};
  const observationsPropres: Record<Id, string> = {};
  const remarquesPropres: Partial<Record<CategorieEvaluation, string>> = {};

  if (utiliseFE) {
    const { aEvaluerOperateurs } = criteresPourOperateurs(parcours.programmeEssai);
    const idsOp = new Set(aEvaluerOperateurs.map((c) => c.id));
    for (const c of aEvaluerOperateurs) {
      const val = d.notes[c.id];
      if (typeof val !== "number" || !Number.isInteger(val) || val < 1 || val > 5) {
        throw new RegleMetierError(`Attribuez une note entière de 1 à 5 pour « ${c.intitule} ».`);
      }
      notesPropres[c.id] = val;
    }
    for (const [id, obs] of Object.entries(d.observations ?? {})) {
      if (!idsOp.has(id) || typeof obs !== "string") continue;
      if (obs.trim()) observationsPropres[id] = obs.trim();
    }
    for (const cat of CATEGORIES_EVALUATION) {
      const val = d.remarquesParCategorie?.[cat.id];
      if (typeof val === "string" && val.trim()) {
        remarquesPropres[cat.id] = val.trim();
      }
    }
  } else {
    const questions = parcours.programmeEssai.questionsSubjectives;
    if (questions.length === 0) throw new RegleMetierError("Aucune question définie.");
    for (const q of questions) {
      const val = d.notes[q.id];
      if (typeof val !== "number" || !Number.isInteger(val) || val < 1 || val > 5) {
        throw new RegleMetierError(`Attribuez une note entière de 1 à 5 pour « ${q.categorie} ».`);
      }
      notesPropres[q.id] = val;
    }
  }

  const trigramme = (d.trigramme?.trim() || genererTrigramme(nomComplet(session.utilisateur)))
    .toUpperCase()
    .slice(0, 6);

  const repos = getRepositories();
  const existantes = await repos.reponsesTestSubjectif.lister({ projetId, participantId: session.utilisateur.id });
  const maintenant = new Date().toISOString();
  let entiteId: Id;

  if (existantes[0]) {
    await repos.reponsesTestSubjectif.modifier(existantes[0].id, {
      trigramme,
      notes: notesPropres,
      observations: observationsPropres,
      remarquesParCategorie: remarquesPropres,
      avisGeneral: d.avisGeneral.trim(),
      pointsPositifs: d.pointsPositifs.trim(),
      pointsNegatifs: d.pointsNegatifs.trim(),
      recommande: d.recommande,
      soumiseLe: maintenant,
    });
    entiteId = existantes[0].id;
  } else {
    const creee = await repos.reponsesTestSubjectif.creer({
      projetId,
      participantId: session.utilisateur.id,
      trigramme,
      notes: notesPropres,
      observations: observationsPropres,
      remarquesParCategorie: remarquesPropres,
      avisGeneral: d.avisGeneral.trim(),
      pointsPositifs: d.pointsPositifs.trim(),
      pointsNegatifs: d.pointsNegatifs.trim(),
      recommande: d.recommande,
      soumiseLe: maintenant,
    });
    entiteId = creee.id;
  }

  await journaliser(session, {
    action: "essai.subjectif.soumettre",
    entiteType: TypeEntite.REPONSE_ESSAI,
    entiteId,
    projet,
    apres: { participant: nomComplet(session.utilisateur), trigramme, recommande: d.recommande, notes: notesPropres },
  });

  if (projet.suiveurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.suiveurId,
      type: TypeNotification.DEMANDE_TRAITEE,
      titre: `Réponse aux tests : ${projet.nom}`,
      message: `${nomComplet(session.utilisateur)} a complété son évaluation sur ${projet.code}.`,
      lien: `/projets/${projet.id}/essais`,
    });
  }
}

export async function enregistrerRapportEssai(
  session: Session,
  projetId: Id,
  d: { conclusion: string; recommandation: AvisRapportEssai; finaliser: boolean; redaction?: ContenuRapportEssai },
) {
  const projet = await chargerProjet(projetId);
  verifierAcces(session, "essai.gerer", ressourceProjet(projet));
  exigerProjetModifiable(projet);
  const parcours = await assurerDossierParcours(projet);

  if (d.finaliser && d.conclusion.trim().length < 15) {
    throw new RegleMetierError(
      "Justifiez la décision en une phrase (au moins 15 caractères) pour finaliser le rapport d'évaluation.",
    );
  }

  if (d.finaliser && d.redaction && !d.redaction.decisionChoisie) {
    throw new RegleMetierError("Choisissez une décision (Validé, Validé sous conditions ou Non recommandé) pour finaliser le rapport d'évaluation.");
  }

  const maintenant = new Date().toISOString();
  const nouveauStatut = d.finaliser
    ? StatutBrancheEssais.RAPPORT_FINALISE
    : parcours.statutEssais === StatutBrancheEssais.NON_DEMARREE
      ? StatutBrancheEssais.ESSAIS_EN_COURS
      : parcours.statutEssais;

  await getRepositories().parcours.modifier(parcours.id, {
    statutEssais: nouveauStatut,
    programmeEssai:
      d.finaliser && parcours.programmeEssai.campagneSubjectiveStatut === "OUVERTE"
        ? { ...parcours.programmeEssai, campagneSubjectiveStatut: "CLOTUREE" }
        : parcours.programmeEssai,
    rapportEssai: {
      finalise: d.finaliser || parcours.rapportEssai.finalise,
      finaliseParId: d.finaliser ? session.utilisateur.id : parcours.rapportEssai.finaliseParId,
      finaliseLe: d.finaliser ? maintenant : parcours.rapportEssai.finaliseLe,
      conclusion: d.conclusion.trim(),
      recommandation: d.recommandation,
      redaction: d.redaction ?? parcours.rapportEssai.redaction,
    },
  });

  await journaliser(session, {
    action: d.finaliser ? "essai.rapport.finaliser" : "essai.rapport.enregistrer",
    entiteType: TypeEntite.PARCOURS,
    entiteId: parcours.id,
    projet,
    avant: { finalise: parcours.rapportEssai.finalise },
    apres: { finalise: d.finaliser || parcours.rapportEssai.finalise, recommandation: d.recommandation },
  });

  if (d.finaliser && projet.porteurId && projet.porteurId !== session.utilisateur.id) {
    await notifier({
      destinataireId: projet.porteurId,
      type: TypeNotification.RAPPORT_ESSAI_PRET,
      titre: `Rapport d'essai disponible : ${projet.nom}`,
      message: `La cellule a finalisé le rapport d'essai de ${projet.code} (${d.recommandation}).`,
      lien: `/projets/${projet.id}/parcours`,
    });
  }
}

// -----------------------------------------------------------------------------
// 4. Génération de documents (PDF, LibreOffice Writer .odt & Calc .ods pour STB)
// -----------------------------------------------------------------------------

export async function genererDocumentProjet(
  session: Session,
  projetId: Id,
  type: TypeDocumentGenere,
  format: "pdf" | "odt" | "ods",
): Promise<{ bytes: Uint8Array; mime: string; nomFichier: string }> {
  const vue = await obtenirParcoursProjet(session, projetId);
  if (type === TypeDocumentGenere.FICHE_DESCRIPTIVE) {
    verifierAcces(session, "ficheDescriptive.telecharger", ressourceProjet(vue.projet));
  }

  const nomsParticipants = new Map(vue.reponsesSubjectives.map((r) => [r.participantId, r.participantNom]));
  let doc: DocumentModele;

  switch (type) {
    case TypeDocumentGenere.STB:
      doc = construireDocumentSTB(vue.contexteDoc, vue.parcours.stb);
      break;
    case TypeDocumentGenere.CDC:
      doc = construireDocumentCDC(vue.contexteDoc, vue.parcours.cdc);
      break;
    case TypeDocumentGenere.CCTP:
      doc = construireDocumentCCTP(vue.contexteDoc, vue.parcours);
      break;
    case TypeDocumentGenere.CCAP:
      doc = construireDocumentCCAP(vue.contexteDoc, vue.parcours);
      break;
    case TypeDocumentGenere.PROGRAMME_ESSAI:
      doc = construireDocumentProgrammeEssai(vue.contexteDoc, vue.parcours.programmeEssai);
      break;
    case TypeDocumentGenere.FICHE_EVALUATION:
      doc = construireDocumentFicheEvaluation(
        vue.contexteDoc,
        vue.parcours.programmeEssai,
        vue.reponsesSubjectives,
        nomsParticipants,
      );
      break;
    case TypeDocumentGenere.RAPPORT_ESSAI:
      doc = construireDocumentRapportEssai(vue.contexteDoc, vue.parcours, vue.reponsesSubjectives, nomsParticipants);
      break;
    case TypeDocumentGenere.FICHE_DESCRIPTIVE:
      doc = construireDocumentFicheDescriptive(vue.contexteDoc, vue.projet, vue.parcours, vue.reponsesSubjectives, {
        avancement: vue.avancement,
        budgetConsommeCentimes: vue.budgetConsommeCentimes,
      });
      break;
  }

  const prefix = type.toLowerCase().replaceAll("_", "-");
  const slug = vue.projet.code.toLowerCase().replace(/[^a-z0-9-]+/g, "-");

  if (format === "ods") {
    if (type === TypeDocumentGenere.FICHE_EVALUATION && doc.feOfficiel) {
      return {
        bytes: genererFeOds(doc.feOfficiel, doc.celluleId),
        mime: "application/vnd.oasis.opendocument.spreadsheet",
        nomFichier: `${prefix}-${slug}.ods`,
      };
    }
    if (type !== TypeDocumentGenere.STB || !doc.stbOfficiel) {
      throw new RegleMetierError("L'export LibreOffice Calc (.ods) est réservé à la STB et à la Fiche d'Évaluation.");
    }
    return {
      bytes: genererStbOds(doc.stbOfficiel, doc.celluleId),
      mime: "application/vnd.oasis.opendocument.spreadsheet",
      nomFichier: `${prefix}-${slug}.ods`,
    };
  }

  const bytes = format === "odt" ? genererOdt(doc) : genererPdf(doc);
  const mime =
    format === "odt" ? "application/vnd.oasis.opendocument.text" : "application/pdf";
  return { bytes, mime, nomFichier: `${prefix}-${slug}.${format}` };
}
