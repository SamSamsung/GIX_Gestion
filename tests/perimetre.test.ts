import { describe, expect, it } from "vitest";
import { Role, type Permission } from "@/domain";
import { construireContexte } from "@/server/access/contexte";
import { filtreProjets } from "@/server/access/perimetre";
import { creerRepositoriesMemoire } from "@/server/data/memory/repositories-memoire";
import { donneesFictives } from "@/server/data/memory/donnees-fictives";

async function projetsVisibles(utilisateurId: string, permission: Permission = "projet.lire") {
  const repos = creerRepositoriesMemoire(donneesFictives());
  const u = (await repos.utilisateurs.trouverParId(utilisateurId))!;
  const ctx = await construireContexte(u, repos);
  return (await repos.projets.lister(filtreProjets(ctx, permission))).map((p) => p.id).sort();
}

describe("filtrage des projets par périmètre (données fictives)", () => {
  it("membre simple : projets affectés", async () => {
    expect(await projetsVisibles("usr_mbr_dev1")).toEqual(["prj_portail"]);
    expect(await projetsVisibles("usr_mbr_dev1", "budget.lire")).toEqual([]);
  });
  it("membre porteur d'un projet : cumule affectés et portés en lecture, portés seulement pour le pilotage", async () => {
    expect(await projetsVisibles("usr_mbr_dev2", "projet.lire")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_mbr_dev2", "budget.lire")).toEqual(["prj_outillage"]);
  });
  it("porteur affecté ailleurs : cumule portés et affectés en lecture, portés seulement pour le pilotage", async () => {
    expect(await projetsVisibles("usr_port_dev", "projet.lire")).toEqual(["prj_outillage", "prj_portail"]);
    expect(await projetsVisibles("usr_port_dev", "budget.lire")).toEqual(["prj_portail"]);
    expect(await projetsVisibles("usr_port_data")).toEqual(["prj_crm", "prj_satisfaction"]);
  });
  it("directeur de programme : tous les projets de l'entreprise", async () => {
    expect(await projetsVisibles("usr_dir")).toHaveLength(5);
  });
  it("les projets supprimés (logiquement) disparaissent", async () => {
    const repos = creerRepositoriesMemoire(donneesFictives());
    await repos.projets.modifier("prj_crm", { supprimeLe: "2026-12-01T00:00:00.000Z", supprimeParId: "usr_dir" });
    const dir = (await repos.utilisateurs.trouverParId("usr_dir"))!;
    const ctx = await construireContexte(dir, repos);
    expect(ctx.role).toBe(Role.DIRECTEUR_PROGRAMME);
    const ids = (await repos.projets.lister(filtreProjets(ctx, "projet.lire"))).map((p) => p.id);
    expect(ids).not.toContain("prj_crm");
  });
});
