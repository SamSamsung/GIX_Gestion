import type { Metadata } from "next";
import { UserPlus } from "lucide-react";
import { LIBELLE_ROLE, Role } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { getRepositories } from "@/server/data";
import { listerUtilisateurs } from "@/server/services/utilisateurs";
import { actionCreerUtilisateur, actionModifierUtilisateur } from "../actions";
import { Champ, Formulaire } from "@/components/formulaire";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";

export const metadata: Metadata = { title: "Utilisateurs" };

type Cel = { id: string; libelle: string; actif: boolean };

function ChampsUtilisateur({ p, cellules, u }: { p: string; cellules: Cel[]; u?: { prenom: string; nom: string; email: string; role: Role; celluleId: string | null } }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <Champ id={`${p}-prenom`} libelle="Prénom"><Input id={`${p}-prenom`} name="prenom" required defaultValue={u?.prenom} /></Champ>
      <Champ id={`${p}-nom`} libelle="Nom"><Input id={`${p}-nom`} name="nom" required defaultValue={u?.nom} /></Champ>
      <Champ id={`${p}-email`} libelle="Adresse électronique"><Input id={`${p}-email`} name="email" type="email" required defaultValue={u?.email} /></Champ>
      <Champ id={`${p}-role`} libelle="Rôle">
        <Select id={`${p}-role`} name="role" defaultValue={u?.role ?? Role.MEMBRE_CELLULE}>
          {Object.values(Role).map((r) => <option key={r} value={r}>{LIBELLE_ROLE[r]}</option>)}
        </Select>
      </Champ>
      <Champ id={`${p}-cel`} libelle="Cellule" aide="Obligatoire pour membres et porteurs.">
        <Select id={`${p}-cel`} name="celluleId" defaultValue={u?.celluleId ?? ""}>
          <option value="">Aucune</option>
          {cellules.filter((c) => c.actif || c.id === u?.celluleId).map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
        </Select>
      </Champ>
    </div>
  );
}

export default async function PageUtilisateurs() {
  const session = await exigerPermission("utilisateur.gerer");
  const [lignes, cellules, bruts] = await Promise.all([
    listerUtilisateurs(session),
    getRepositories().cellules.lister(undefined, { trierPar: "libelle" }),
    getRepositories().utilisateurs.lister(),
  ]);
  const parId = new Map(bruts.map((u) => [u.id, u]));
  return (
    <>
      <PageHeader titre="Utilisateurs" description="Comptes, rôles et rattachement aux cellules. Le rôle détermine les écrans et le périmètre de chacun." />
      <div className="mb-6">
        <Repli titre={<span className="flex items-center gap-2"><UserPlus className="size-4" aria-hidden /> Ajouter un utilisateur</span>}>
          <Formulaire action={actionCreerUtilisateur} libelle="Créer le compte" reinitialiser>
            <ChampsUtilisateur p="n" cellules={cellules} />
          </Formulaire>
        </Repli>
      </div>
      <Card className="py-0">
        <ul className="divide-y">
          {lignes.map((l) => {
            const u = parId.get(l.id)!;
            return (
              <li key={l.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{l.nomComplet} {!l.actif && <Badge variant="outline">Désactivé</Badge>}</p>
                    <p className="text-xs text-muted-foreground">{l.email}{l.cellule && ` · ${l.cellule}`}</p>
                  </div>
                  <Badge variant="secondary">{LIBELLE_ROLE[l.role]}</Badge>
                </div>
                <Repli titre="Modifier">
                  <Formulaire action={actionModifierUtilisateur} libelle="Enregistrer" taille="sm" champsCaches={{ id: l.id }}>
                    <ChampsUtilisateur p={`u-${l.id}`} cellules={cellules} u={u} />
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="actif" defaultChecked={u.actif} className="size-4 accent-primary" /> Compte actif
                    </label>
                  </Formulaire>
                </Repli>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
