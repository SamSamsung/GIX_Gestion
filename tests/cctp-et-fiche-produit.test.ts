import { inflateRawSync } from "node:zlib";
import { beforeEach, describe, expect, it } from "vitest";
import {
  TypeDocumentGenere,
  creerContenuCctpParDefaut,
  creerFicheDescriptiveVide,
  importerCdcDansCctp,
  type DonneesCDC,
} from "@/domain";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { contractuelDepuisCctp, entreesSommaire } from "@/lib/documents/contractuel";
import type { Repositories } from "@/server/data/repositories";
import { RegleMetierError } from "@/server/services/erreurs";
import {
  enregistrerCCTP,
  enregistrerFicheDescriptive,
  genererDocumentProjet,
  obtenirParcoursProjet,
  soumettreNouveauBesoinSTB,
} from "@/server/services/parcours";
import { construireDocumentFicheDescriptive } from "@/lib/documents/templates";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

function contenuZip(bytes: Uint8Array, nom: string): string {
  const buf = Buffer.from(bytes);
  let offset = 0;
  while (offset + 4 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf-8");
    const debut = offset + 30 + nameLen + extraLen;
    const brut = buf.subarray(debut, debut + compSize);
    if (name === nom) return (method === 0 ? brut : inflateRawSync(brut)).toString("utf-8");
    offset = debut + compSize;
  }
  throw new Error(`${nom} absent`);
}

function nomsZip(bytes: Uint8Array): string[] {
  const buf = Buffer.from(bytes);
  const noms: string[] = [];
  let offset = 0;
  while (offset + 4 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    noms.push(buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf-8"));
    offset += 30 + nameLen + extraLen + compSize;
  }
  return noms;
}

const nbPagesPdf = (bytes: Uint8Array) => (Buffer.from(bytes).toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;

describe("CCTP officiel", () => {
  it("structure en 13 sections, codes d'exigence, documents numérotés, SDMAQ et signataires", () => {
    const contenu = {
      ...creerContenuCctpParDefaut({ objectifs: "Portail unifié" }, "cel_dev"),
      documentsReference: "STB du projet\n[NC-7] Note de cadrage",
      rubriquesExigences: [
        { id: "r1", titre: "Authentification", exigences: [{ id: "e1", priorite: "P" as const, description: "SSO OIDC." }] },
      ],
    };
    const doc = contractuelDepuisCctp(contenu, "Portail", "cel_dev");
    expect(doc.sections).toHaveLength(13);
    expect(doc.intitule).toBe(CONFIG_ORGANISATION.cctp.titre);
    const json = JSON.stringify(doc);
    expect(json).toContain("Exi_Authentification 1_1");
    expect(json).toContain("[DR-01]");
    expect(json).toContain("[NC-7]");
    expect(json).toContain(CONFIG_ORGANISATION.cctp.sdmaqParDefaut[0]!.texte.slice(0, 40));
    // Les aides à la rédaction ne sont jamais exportées
    expect(json).not.toContain(CONFIG_ORGANISATION.cctp.aidesRedaction.termes);
    expect(doc.signataires.length).toBeGreaterThan(0);
    expect(entreesSommaire(doc).some((e) => e.numero === "7.1." && e.titre === "Authentification")).toBe(true);
  });

  it("import depuis le CDC : seuls les champs renseignés remplacent ceux du CCTP", () => {
    const base = creerContenuCctpParDefaut({ objectifs: "Objet initial" });
    const cdc = {
      objet: "",
      justificationBesoin: "Besoin CDC",
      anneeNotificationMarche: "",
      documentsReference: "Doc CDC",
      sigles: [{ id: "s", sigle: "SSO", signification: "Single Sign-On" }],
      contexteBesoin: "Contexte CDC",
      rubriquesExigences: [{ id: "r", titre: "Sécurité", exigences: [{ id: "e", priorite: "S", description: "Chiffrement" }] }],
      annexeSchemaDescription: "",
      annexeSchemaImageDataUrl: null,
      annexeSchemaImageNom: null,
      annexePlanningPhases: [],
      signataires: [],
    } as unknown as DonneesCDC;
    const r = importerCdcDansCctp(base, cdc);
    expect(r.objet).toBe("Objet initial");
    expect(r.justificationBesoin).toBe("Besoin CDC");
    expect(r.contexteBesoin).toBe("Contexte CDC");
    expect(r.sigles[0]?.sigle).toBe("SSO");
    expect(r.rubriquesExigences[0]?.titre).toBe("Sécurité");
    expect(r.signataires).toEqual(base.signataires);
    expect(r.sdmaq).toEqual(base.sdmaq);
  });

  it("soumission à la SA refusée sans exigence technique, export ODT/PDF complet", async () => {
    const op1 = await sessionDe(repos, "usr_porteur_op1");
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const { projetId } = await soumettreNouveauBesoinSTB(op1, {
      nom: "Bornes de commande",
      celluleId: "cel_dev",
      programmeId: "prg_si",
      dateEmission: "2026-12-08",
      delai: "< 18 mois",
      priorite: "P2",
      budget: "",
      division: "Vente",
      specialite: "",
      poc: "A. Mercier",
      casUsage: "Prise de commande autonome en boutique.",
      contraintes: "",
      developpementP1: "Bornes tactiles.",
      developpementP2: "",
      developpementP3: "",
      divers: "",
    });
    const contenu = { ...creerContenuCctpParDefaut({}, "cel_dev"), objet: "Fourniture de bornes de commande" };
    await expect(enregistrerCCTP(lea, projetId, contenu, true)).rejects.toThrow(RegleMetierError);

    await enregistrerCCTP(
      lea,
      projetId,
      {
        ...contenu,
        rubriquesExigences: [
          { id: "r", titre: "Paiement", exigences: [{ id: "e", priorite: "P", description: "Paiement sans contact." }] },
        ],
        fournitures: [{ id: "f", intitule: "Bornes", description: "10 bornes tactiles" }],
      },
      true,
    );
    const odt = await genererDocumentProjet(lea, projetId, TypeDocumentGenere.CCTP, "odt");
    const content = contenuZip(odt.bytes, "content.xml");
    expect(content).toContain("Exi_Paiement 1_1");
    expect(content).toContain("10 bornes tactiles");
    expect(content).toContain("SDMAQ");
    expect(content).toContain(CONFIG_ORGANISATION.cctp.mentionApprobation);
    expect(contenuZip(odt.bytes, "styles.xml")).toContain("office:font-face-decls");
    const pdf = await genererDocumentProjet(lea, projetId, TypeDocumentGenere.CCTP, "pdf");
    const texte = Buffer.from(pdf.bytes).toString("latin1");
    expect(texte).toContain("Exi_Paiement 1_1");
    expect(nbPagesPdf(pdf.bytes)).toBeGreaterThanOrEqual(4);
  });
});

describe("Fiche Descriptive Produit", () => {
  it("se remplit automatiquement depuis les autres fiches", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const vuePortail = await obtenirParcoursProjet(lea, "prj_portail");
    const docPortail = construireDocumentFicheDescriptive(
      vuePortail.contexteDoc,
      vuePortail.projet,
      vuePortail.parcours,
      vuePortail.reponsesSubjectives,
    );
    expect(docPortail.fdpOfficiel?.fabricant.nom).toBe("Fournil Numérique SAS");
    expect(docPortail.fdpOfficiel?.evaluations[0]?.note).not.toBeNull();

    const karim = await sessionDe(repos, "usr_suiv_data");
    const vueSat = await obtenirParcoursProjet(karim, "prj_crm");
    const docSat = construireDocumentFicheDescriptive(
      vueSat.contexteDoc,
      vueSat.projet,
      vueSat.parcours,
      vueSat.reponsesSubjectives,
    );
    expect(docSat.fdpOfficiel?.statut).toBe("VALIDE");
  });

  it("les compléments manuels priment sur les valeurs automatiques", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const { redigeParId: _r, derniereMajLe: _d, ...vide } = creerFicheDescriptiveVide();
    await enregistrerFicheDescriptive(lea, "prj_portail", {
      ...vide,
      fabricantNom: "Boulange Tech",
      statut: "SOUS_CONDITIONS",
      ergonomie: { note: 2.3, commentaire: "Saisie manuelle" },
      pointsForts: "Installation rapide",
    });
    const vue = await obtenirParcoursProjet(lea, "prj_portail");
    expect(vue.parcours.ficheDescriptive.ergonomie.note).toBe(2.5);
    const fdp = construireDocumentFicheDescriptive(vue.contexteDoc, vue.projet, vue.parcours, vue.reponsesSubjectives)
      .fdpOfficiel!;
    expect(fdp.fabricant.nom).toBe("Boulange Tech");
    expect(fdp.statut).toBe("SOUS_CONDITIONS");
    expect(fdp.evaluations[0]).toMatchObject({ note: 2.5, commentaire: "Saisie manuelle" });
    expect(fdp.pointsForts[0]).toBe("Installation rapide");
    expect(fdp.pointsForts.length).toBeGreaterThan(1);
  });

  it("export ODT et PDF sur une seule page avec les icônes du gabarit", async () => {
    const lea = await sessionDe(repos, "usr_mbr_dev1");
    const pdf = await genererDocumentProjet(lea, "prj_portail", TypeDocumentGenere.FICHE_DESCRIPTIVE, "pdf");
    const texte = Buffer.from(pdf.bytes).toString("latin1");
    expect(nbPagesPdf(pdf.bytes)).toBe(1);
    expect(texte).toContain("FICHE DESCRIPTIVE PRODUIT");
    expect(texte).toContain("/DCTDecode");

    const odt = await genererDocumentProjet(lea, "prj_portail", TypeDocumentGenere.FICHE_DESCRIPTIVE, "odt");
    const noms = nomsZip(odt.bytes);
    expect(noms.filter((n) => n.startsWith("Pictures/")).length).toBeGreaterThanOrEqual(7);
    const content = contenuZip(odt.bytes, "content.xml");
    expect(content).toContain("FICHE DESCRIPTIVE PRODUIT");
    expect(content).toContain("Fournil Numérique SAS");
  });
});
