import { describe, expect, it } from "vitest";
import { verifierChaineAudit } from "@/server/audit/integrite";
import { creerRepositoriesMemoire } from "@/server/data/memory/repositories-memoire";
import { donneesFictives } from "@/server/data/memory/donnees-fictives";
import { EntiteIntrouvableError } from "@/server/data/repositories";

const repos = () => creerRepositoriesMemoire(donneesFictives());

describe("repositories en mémoire", () => {
  it("filtre : valeur exacte, liste IN, liste vide = rien", async () => {
    const r = repos();
    expect(await r.projets.compter({ programmeId: "prg_si" })).toBe(3);
    expect(await r.projets.compter({ id: ["prj_crm", "prj_cloud"] })).toBe(2);
    expect(await r.projets.compter({ id: [] })).toBe(0);
  });

  it("copie défensive : muter un résultat ne modifie pas le stockage", async () => {
    const r = repos();
    const p = (await r.projets.trouverParId("prj_crm"))!;
    p.nom = "piraté";
    expect((await r.projets.trouverParId("prj_crm"))!.nom).toBe("Référentiel client unique");
  });

  it("création, modification horodatées et suppression logique/physique", async () => {
    const r = repos();
    const c = await r.cellules.creer({ code: "X", libelle: "Test", actif: true });
    expect(c.id).toMatch(/^cel_/);
    const m = await r.cellules.modifier(c.id, { libelle: "Modifiée", id: "autre" } as never);
    expect(m.id).toBe(c.id);
    expect(m.libelle).toBe("Modifiée");
    await expect(r.cellules.modifier("inconnu", {})).rejects.toBeInstanceOf(EntiteIntrouvableError);

    const prg = await r.programmes.creer({
      portefeuilleId: "ptf_transfo",
      code: "TMP",
      nom: "Temp",
      description: "",
      chefDepartementId: "usr_chef_dep",
      couleur: "#4f6df5",
      url: null,
      ordre: 99,
      dateDebut: "2026-01-01",
      dateFin: "2026-12-31",
    });
    await r.programmes.supprimer(prg.id);
    expect(await r.programmes.trouverParId(prg.id)).toBeNull();
  });

  it("audit : append-only, chaîné, altération détectée", async () => {
    const r = repos();
    const base = {
      acteurId: "usr_chef_dep",
      acteurRole: "CHEF_DEPARTEMENT" as const,
      entiteType: "PROJET" as const,
      entiteId: "prj_crm",
      projetId: "prj_crm",
      programmeId: "prg_client",
    };
    await r.audit.ajouter({ ...base, action: "projet.modifier", avant: { nom: "A" }, apres: { nom: "B" } });
    await r.audit.ajouter({ ...base, action: "projet.modifier", avant: { nom: "B" }, apres: { nom: "C" } });
    const journal = await r.audit.listerChronologique();
    expect(journal[1]!.hashPrecedent).toBe(journal[0]!.hash);
    expect(verifierChaineAudit(journal)).toEqual({ integre: true, nombre: 2 });

    const falsifie = journal.map((e, i) => (i === 0 ? { ...e, apres: { nom: "Z" } } : e));
    expect(verifierChaineAudit(falsifie)).toMatchObject({ integre: false, premierEvenementCorrompu: journal[0]!.id });
    expect("modifier" in r.audit).toBe(false);
  });
});
