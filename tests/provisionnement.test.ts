import { beforeEach, describe, expect, it } from "vitest";
import { droitsDepuisGroupes } from "@/config/annuaire";
import { verifierChaineAudit } from "@/server/audit/integrite";
import { AuthentificationError } from "@/server/auth/auth-provider";
import { trouverDansAnnuaire } from "@/server/auth/annuaire-fictif";
import { provisionner } from "@/server/auth/provisionnement";
import type { Repositories } from "@/server/data/repositories";
import { reinitialiserDonnees } from "./aide-session";

let repos: Repositories;
beforeEach(() => {
  repos = reinitialiserDonnees();
});

describe("provisionnement à la connexion", () => {
  it("retrouve un compte existant sans rien créer ni modifier", async () => {
    const avant = await repos.utilisateurs.compter();
    const u = await provisionner(trouverDansAnnuaire("E1007")!, repos);
    expect(u.id).toBe("usr_mbr_dev1");
    expect(await repos.utilisateurs.compter()).toBe(avant);
    expect(await repos.audit.lister({ entiteId: "usr_mbr_dev1" })).toHaveLength(0);
  });

  it("crée le compte à la première connexion, puis le réutilise", async () => {
    const avant = await repos.utilisateurs.compter();
    const camille = trouverDansAnnuaire("E1011")!;
    const u1 = await provisionner(camille, repos);
    expect(u1).toMatchObject({ prenom: "Camille", role: "MEMBRE_CELLULE", celluleId: "cel_dev", idExterne: "E1011", actif: true });
    const u2 = await provisionner(camille, repos);
    expect(u2.id).toBe(u1.id);
    expect(await repos.utilisateurs.compter()).toBe(avant + 1);
    const evts = await repos.audit.lister({ entiteId: u1.id });
    expect(evts.map((e) => e.action)).toEqual(["utilisateur.provisionner"]);
  });

  it("refuse l'accès sans groupe GIX et ne crée aucun compte", async () => {
    const avant = await repos.utilisateurs.compter();
    await expect(provisionner(trouverDansAnnuaire("E1012")!, repos)).rejects.toBeInstanceOf(AuthentificationError);
    expect(await repos.utilisateurs.compter()).toBe(avant);
  });

  it("resynchronise nom, rôle et cellule depuis l'annuaire (mutation), et trace le changement", async () => {
    const lea = trouverDansAnnuaire("E1007")!;
    const u = await provisionner({ ...lea, nom: "Garnier-Petit", groupes: ["GIX-MEMBRES-INFRA"] }, repos);
    expect(u).toMatchObject({ id: "usr_mbr_dev1", nom: "Garnier-Petit", celluleId: "cel_infra" });
    const evt = (await repos.audit.lister({ entiteId: "usr_mbr_dev1", action: "utilisateur.synchroniser" }))[0]!;
    expect(evt.avant).toMatchObject({ nom: "Garnier", celluleId: "cel_dev" });
    expect(verifierChaineAudit(await repos.audit.listerChronologique()).integre).toBe(true);
  });

  it("rattache par adresse un compte qui n'avait pas encore d'identifiant d'annuaire", async () => {
    await repos.utilisateurs.modifier("usr_mbr_data", { idExterne: null });
    const u = await provisionner(trouverDansAnnuaire("E1010")!, repos);
    expect(u.id).toBe("usr_mbr_data");
    expect(u.idExterne).toBe("E1010");
  });

  it("prend le rôle le plus élevé quand plusieurs groupes GIX s'appliquent", () => {
    expect(droitsDepuisGroupes(["GIX-PORTEURS", "GIX-MEMBRES-DEV"])).toEqual({ role: "MEMBRE_CELLULE", celluleId: "cel_dev" });
    expect(droitsDepuisGroupes(["GIX-MEMBRES-DEV", "GIX-SUIVEURS-DEV", "AUTRE"])).toEqual({ role: "SUIVEUR_PROJET", celluleId: "cel_dev" });
    expect(droitsDepuisGroupes(["GIX-SUIVEURS-DEV", "GIX-CHEFS-CELLULE-DEV"])).toEqual({ role: "CHEF_CELLULE", celluleId: "cel_dev" });
    expect(droitsDepuisGroupes(["GIX-CHEFS-CELLULE-DEV", "GIX-CHEFS-DEPARTEMENT"])).toEqual({ role: "CHEF_DEPARTEMENT", celluleId: null });
    expect(droitsDepuisGroupes(["GIX-SERVICE-ADMIN", "GIX-PORTEURS"])).toEqual({ role: "SERVICE_ADMINISTRATIF", celluleId: null });
    expect(droitsDepuisGroupes(["TOUS-SALARIES"])).toBeNull();
  });
});
