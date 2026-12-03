import { describe, expect, it } from "vitest";
import { Role } from "@/domain";
import { construireContexte } from "@/server/access/contexte";
import { filtreProjets } from "@/server/access/perimetre";
import { creerRepositoriesMemoire } from "@/server/data/memory/repositories-memoire";
import { donneesFictives } from "@/server/data/memory/donnees-fictives";

async function projetsVisibles(utilisateurId: string) {
  const repos = creerRepositoriesMemoire(donneesFictives());
  const u = (await repos.utilisateurs.trouverParId(utilisateurId))!;
  const ctx = await construireContexte(u, repos);
  return (await repos.projets.lister(filtreProjets(ctx, "projet.lire"))).map((p) => p.id).sort();
}

describe("filtrage des projets par périmètre (données fictives)", () => {
  it("membre : projets affectés", async () => {
    expect(await projetsVisibles("usr_mbr_dev2")).toEqual(["prj_outillage", "prj_portail"]);
  });
  it("porteur : projets portés", async () => {
    expect(await projetsVisibles("usr_port_data")).toEqual(["prj_crm", "prj_satisfaction"]);
  });
  it("directeur : projets de ses programmes", async () => {
    expect(await projetsVisibles("usr_dir_si")).toEqual(["prj_cloud", "prj_outillage", "prj_portail"]);
  });
  it("admin : tout", async () => {
    expect(await projetsVisibles("usr_admin")).toHaveLength(5);
  });
  it("les projets supprimés (logiquement) disparaissent", async () => {
    const repos = creerRepositoriesMemoire(donneesFictives());
    await repos.projets.modifier("prj_crm", { supprimeLe: "2026-12-01T00:00:00.000Z", supprimeParId: "usr_admin" });
    const admin = (await repos.utilisateurs.trouverParId("usr_admin"))!;
    const ctx = await construireContexte(admin, repos);
    expect(ctx.role).toBe(Role.ADMIN);
    const ids = (await repos.projets.lister(filtreProjets(ctx, "projet.lire"))).map((p) => p.id);
    expect(ids).not.toContain("prj_crm");
  });
});
