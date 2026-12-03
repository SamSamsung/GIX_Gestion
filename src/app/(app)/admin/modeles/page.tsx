import type { Metadata } from "next";
import { LIBELLE_PHASE } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { listerModeles } from "@/server/services/admin";
import { actionActivationModele } from "../actions";
import { BoutonAction } from "@/components/formulaire";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Modèles de projet" };

export default async function PageModeles() {
  const session = await exigerPermission("modele.gerer");
  const modeles = await listerModeles(session);
  return (
    <>
      <PageHeader titre="Modèles de projet" description="Tout projet est créé à partir d'un modèle actif. Le modèle fixe les lots, jalons et conditions de chaque gate." />
      <div className="flex flex-col gap-6">
        {modeles.map((m) => (
          <Card key={m.id}>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>{m.nom} <Badge variant={m.actif ? "success" : "outline"}>{m.actif ? "Actif" : "Inactif"}</Badge></CardTitle>
                  <p className="text-sm text-muted-foreground">{m.code} · {m.description} · utilisé par {m.projets} projet(s)</p>
                </div>
                <BoutonAction action={actionActivationModele} champs={{ id: m.id, actif: m.actif ? "non" : "oui" }} libelle={m.actif ? "Désactiver" : "Activer"} />
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lots par défaut</p><ul>{m.lots.map((l) => <li key={l}>{l}</li>)}</ul></div>
                <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jalons par défaut</p><ul>{m.jalons.map((j) => <li key={j}>{j}</li>)}</ul></div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Conditions de sortie de chaque phase (gates)</p>
                <div className="grid gap-3 md:grid-cols-5">
                  {m.gates.map((g) => (
                    <div key={g.phase} className="rounded-md border p-3 text-sm">
                      <p className="mb-1 font-medium">{LIBELLE_PHASE[g.phase]}</p>
                      <ul className="list-inside list-disc text-xs text-muted-foreground">{g.exigences.map((e) => <li key={e}>{e}</li>)}</ul>
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">L&apos;édition fine des gates est prévue dans une version ultérieure. En attendant, les modèles sont définis dans les données de référence.</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
