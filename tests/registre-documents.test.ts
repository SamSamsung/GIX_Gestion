import { beforeEach, describe, expect, it } from "vitest";
import { StatutBrancheAdmin, StatutBrancheEssais, creerDossierParcoursInitial, type DossierParcours } from "@/domain";
import { construireRegistreDocuments } from "@/lib/documents/registre";
import type { Repositories } from "@/server/data/repositories";
import { obtenirRegistreProjet } from "@/server/services/registre-documents";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

const ORDRE = ["STB", "CDC", "CCTP", "CCAP", "ACTE_ENGAGEMENT", "PROGRAMME_ESSAI", "FICHE_EVALUATION", "RAPPORT_ESSAI", "FICHE_DESCRIPTIVE"];

function dossierVide(): DossierParcours {
  return {
    ...creerDossierParcoursInitial({
      id: "prj_test",
      nom: "Test",
      description: "",
      objectifs: "",
      beneficiaires: "",
      perimetre: "",
      dateFin: null,
      budgetTotal: null,
    } as Parameters<typeof creerDossierParcoursInitial>[0]),
    id: "par_test",
    creeLe: "2026-01-01T00:00:00.000Z",
    modifieLe: "2026-01-01T00:00:00.000Z",
  };
}

describe("Registre chronologique des documents", () => {
  it("suit l'ordre du parcours et ne propose rien à télécharger tant que rien n'est commencé", () => {
    const r = construireRegistreDocuments(dossierVide(), { completionFiche: 0, peutTelechargerFiche: false });
    expect(r.map((e) => e.cle)).toEqual(ORDRE);
    expect(r.every((e) => e.statut === "A_FAIRE")).toBe(true);
    expect(r.every((e) => e.formats.length === 0)).toBe(true);
  });

  it("reflète l'avancement du parcours (CDC non requis, CCTP validé, acte signé, essais en cours)", () => {
    const d = dossierVide();
    d.stb = { ...d.stb, soumis: true, soumisLe: "2026-02-01T10:00:00.000Z", casUsage: "Suivre les lots" };
    d.cdc = { ...d.cdc, statut: "NON_REQUIS" };
    d.statutAdmin = StatutBrancheAdmin.ACTE_ENGAGEMENT_SIGNE;
    d.ccap = { ...d.ccap, clausesAdministratives: "Clauses" };
    d.marche = { ...d.marche, acteEngagementSigne: true, dateSignatureActe: "2026-06-10" };
    d.statutEssais = StatutBrancheEssais.ESSAIS_EN_COURS;
    const r = Object.fromEntries(
      construireRegistreDocuments(d, { completionFiche: 40, peutTelechargerFiche: true }).map((e) => [e.cle, e]),
    );
    expect(r.STB!.statut).toBe("TERMINE");
    expect(r.STB!.formats).toEqual(["pdf", "ods"]);
    expect(r.CDC!.statut).toBe("NON_REQUIS");
    expect(r.CCTP!.statut).toBe("TERMINE");
    expect(r.CCAP!.statut).toBe("TERMINE");
    expect(r.ACTE_ENGAGEMENT!.statut).toBe("TERMINE");
    expect(r.ACTE_ENGAGEMENT!.formats).toEqual([]);
    expect(r.PROGRAMME_ESSAI!.statut).toBe("TERMINE");
    expect(r.FICHE_EVALUATION!.statut).toBe("EN_COURS");
    expect(r.RAPPORT_ESSAI!.statut).toBe("EN_COURS");
    expect(r.FICHE_DESCRIPTIVE!.statut).toBe("EN_COURS");
    expect(r.FICHE_DESCRIPTIVE!.formats).toEqual(["pdf", "odt"]);
  });
});

describe("Registre d'un projet de démonstration", () => {
  let repos: Repositories;
  beforeEach(() => {
    repos = reinitialiserDonnees();
  });

  it("le porteur voit ses documents sans lien vers l'onglet Administratif & Marché", async () => {
    const porteur = await sessionDe(repos, "usr_porteur_op1");
    const membre = await sessionDe(repos, "usr_mbr_dev1");
    const rp = await obtenirRegistreProjet(porteur, "prj_portail");
    const rm = await obtenirRegistreProjet(membre, "prj_portail");
    expect(rp.entrees.map((e) => e.cle)).toEqual(ORDRE);
    expect(rp.ongletMarcheVisible).toBe(false);
    expect(rm.ongletMarcheVisible).toBe(true);
    expect(rm.entrees.find((e) => e.cle === "ACTE_ENGAGEMENT")!.statut).toBe("TERMINE");
  });
});
