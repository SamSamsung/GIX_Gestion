import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { exigerPermission } from "@/server/access/session";
import { LIBELLE_REFERENTIEL, listerReferentiels, type TypeReferentiel } from "@/server/services/admin";
import { actionEnregistrerReferentiel } from "../actions";
import { Formulaire } from "@/components/formulaire";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";

export const metadata: Metadata = { title: "Référentiels" };

type Element = { id: string; code: string; libelle: string; actif: boolean; description?: string; validationAdministrative?: boolean };

function Champs({ type, e }: { type: TypeReferentiel; e?: Element }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
      <Input name="code" aria-label="Code" placeholder="Code" required minLength={2} maxLength={12} defaultValue={e?.code} />
      <Input name="libelle" aria-label="Libellé" placeholder="Libellé" required minLength={2} defaultValue={e?.libelle} />
      {type === "typesLivrable" && (
        <>
          <Input name="description" aria-label="Description" placeholder="Description" className="sm:col-span-2" defaultValue={e?.description} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="validationAdministrative" defaultChecked={e?.validationAdministrative ?? false} className="size-4 accent-primary" /> Validation par le service administratif
          </label>
        </>
      )}
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="actif" defaultChecked={e?.actif ?? true} className="size-4 accent-primary" /> Actif (proposé dans les formulaires)
      </label>
    </div>
  );
}

function Referentiel({ type, elements }: { type: TypeReferentiel; elements: Element[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{LIBELLE_REFERENTIEL[type]} ({elements.length})</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="divide-y rounded-md border">
          {elements.map((e) => (
            <li key={e.id} className="flex flex-col gap-2 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <code className="mr-2 text-xs text-muted-foreground">{e.code}</code>
                  {e.libelle}
                  {e.description && <span className="block text-xs text-muted-foreground">{e.description}</span>}
                </span>
                <span className="flex items-center gap-1.5">
                  {e.validationAdministrative && <Badge variant="warning">Service admin</Badge>}
                  {!e.actif && <Badge variant="outline">Inactif</Badge>}
                </span>
              </div>
              <Repli titre="Modifier">
                <Formulaire action={actionEnregistrerReferentiel} libelle="Enregistrer" taille="sm" champsCaches={{ type, id: e.id }}>
                  <Champs type={type} e={e} />
                </Formulaire>
              </Repli>
            </li>
          ))}
        </ul>
        <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter</span>}>
          <Formulaire action={actionEnregistrerReferentiel} libelle="Ajouter" taille="sm" reinitialiser champsCaches={{ type, id: "" }}>
            <Champs type={type} />
          </Formulaire>
        </Repli>
      </CardContent>
    </Card>
  );
}

export default async function PageReferentiels() {
  const session = await exigerPermission("referentiel.gerer");
  const r = await listerReferentiels(session);
  return (
    <>
      <PageHeader titre="Référentiels" description="Listes de valeurs communes. Un élément désactivé n'est plus proposé mais reste dans l'historique." />
      <div className="grid gap-6 xl:grid-cols-3">
        <Referentiel type="cellules" elements={r.cellules} />
        <Referentiel type="typesLivrable" elements={r.typesLivrable} />
        <Referentiel type="categoriesBudget" elements={r.categoriesBudget} />
      </div>
    </>
  );
}
