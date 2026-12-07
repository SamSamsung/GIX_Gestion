import type { Metadata } from "next";
import { Cloud, CloudLightning, Sun } from "lucide-react";
import { LIBELLE_ETAT_METEO, Meteo } from "@/domain";
import { libelleSemaine } from "@/lib/dates";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirMeteo } from "@/server/services/projet/meteo";
import { actionPublierMeteo } from "../../actions";
import { Champ, Formulaire } from "@/components/formulaire";
import { MeteoBadge } from "@/components/projet/meteo-badge";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Météo projet" };

const AXES = [
  { nom: "globale", libelle: "Météo globale" },
  { nom: "delai", libelle: "Délai" },
  { nom: "cout", libelle: "Coût" },
  { nom: "perimetre", libelle: "Périmètre" },
  { nom: "risques", libelle: "Risques" },
] as const;
const CHOIX = [
  { v: Meteo.VERT, l: "Vert", I: Sun, c: "has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50" },
  { v: Meteo.ORANGE, l: "Orange", I: Cloud, c: "has-[:checked]:border-amber-500 has-[:checked]:bg-amber-50" },
  { v: Meteo.ROUGE, l: "Rouge", I: CloudLightning, c: "has-[:checked]:border-red-600 has-[:checked]:bg-red-50" },
];

export default async function PageMeteo({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("meteo.lire");
  const { id } = await params;
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "meteo.lire"));
  const peut = droitsSurProjet(session, projet)["meteo.publier"];
  const m = await obtenirMeteo(session, id);

  return (
    <div className="flex flex-col gap-6">
      {m.etat === "EN_RETARD" && (
        <Alert variant="erreur">
          <p>
            <strong>Météo en retard.</strong> Elle est obligatoire chaque semaine, avant le vendredi 18 h. Le chef de département et le suiveur du projet sont alertés.
          </p>
        </Alert>
      )}
      {peut && !m.dejaPubliee && (
        <Card>
          <CardHeader>
            <CardTitle>Publier la météo · {libelleSemaine(m.semaine)}</CardTitle>
            <p className="text-sm text-muted-foreground">{LIBELLE_ETAT_METEO[m.etat]}. Une fois publiée, la météo de la semaine n&apos;est plus modifiable.</p>
          </CardHeader>
          <CardContent>
            <Formulaire action={actionPublierMeteo} libelle="Publier la météo de la semaine" champsCaches={{ projetId: id }}>
              <div className="grid gap-4 md:grid-cols-2">
                {AXES.map((a) => (
                  <fieldset key={a.nom} className={a.nom === "globale" ? "md:col-span-2" : ""}>
                    <legend className="mb-1.5 text-sm font-medium">{a.libelle}</legend>
                    <div className="flex flex-wrap gap-2">
                      {CHOIX.map(({ v, l, I, c }) => (
                        <label key={v} className={cn("flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", c)}>
                          <input type="radio" name={a.nom} value={v} required className="sr-only" />
                          <I className="size-4" aria-hidden /> {l}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
              <Champ id="m-faits" libelle="Faits marquants de la semaine">
                <Textarea id="m-faits" name="faitsMarquants" required minLength={5} />
              </Champ>
              <Champ id="m-attention" libelle="Points d'attention" aide="Obligatoire si la météo globale est orange ou rouge.">
                <Textarea id="m-attention" name="pointsAttention" />
              </Champ>
            </Formulaire>
          </CardContent>
        </Card>
      )}
      {m.dejaPubliee && (
        <Alert variant="succes">
          <p>La météo de la semaine est publiée.</p>
        </Alert>
      )}
      <Card className="py-0">
        <CardHeader className="pt-5">
          <CardTitle className="text-base">Historique</CardTitle>
        </CardHeader>
        {m.historique.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Aucune météo publiée.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Semaine</TableHead>
                <TableHead>Globale</TableHead>
                <TableHead>Délai</TableHead>
                <TableHead>Coût</TableHead>
                <TableHead>Périmètre</TableHead>
                <TableHead>Risques</TableHead>
                <TableHead>Commentaire</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {m.historique.map((h) => (
                <TableRow key={h.id}>
                  <TableCell className="whitespace-nowrap">S{h.semaine.slice(-2)} {h.semaine.slice(0, 4)}<p className="text-xs text-muted-foreground">{h.auteur}</p></TableCell>
                  <TableCell><MeteoBadge meteo={h.globale} /></TableCell>
                  <TableCell><MeteoBadge meteo={h.delai} /></TableCell>
                  <TableCell><MeteoBadge meteo={h.cout} /></TableCell>
                  <TableCell><MeteoBadge meteo={h.perimetre} /></TableCell>
                  <TableCell><MeteoBadge meteo={h.risques} /></TableCell>
                  <TableCell className="min-w-64 text-sm">
                    {h.faitsMarquants}
                    {h.pointsAttention && <span className="mt-1 block text-xs text-amber-800">⚠ {h.pointsAttention}</span>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
