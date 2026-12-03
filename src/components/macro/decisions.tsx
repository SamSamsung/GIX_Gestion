import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { LIBELLE_PHASE } from "@/domain";
import type { DecisionsEnAttente } from "@/server/services/projet/gouvernance";
import { LIBELLE_TYPE_CHANGEMENT } from "@/server/services/projet/gouvernance";
import { actionDeciderChangement, actionDeciderPassage } from "@/app/(app)/macro/actions";
import { Champ, Formulaire } from "@/components/formulaire";
import { CriteresGate } from "@/components/projet/criteres-gate";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import { formaterDate } from "@/lib/utils";

function FormDecision({ action, demandeId, peutApprouver = true }: { action: typeof actionDeciderPassage; demandeId: string; peutApprouver?: boolean }) {
  return (
    <Formulaire action={action} libelle="Enregistrer la décision" taille="sm" champsCaches={{ demandeId }}>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Décision</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="decision" value="APPROUVER" required disabled={!peutApprouver} className="accent-primary" /> Approuver
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="decision" value="REFUSER" required className="accent-primary" /> Refuser
          </label>
        </div>
      </fieldset>
      <Champ id={`c-${demandeId}`} libelle="Commentaire" aide="Obligatoire en cas de refus (10 caractères minimum).">
        <Textarea id={`c-${demandeId}`} name="commentaire" className="min-h-16" />
      </Champ>
    </Formulaire>
  );
}

export function DemandesPassage({ passages, moi }: { passages: DecisionsEnAttente["passages"]; moi: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Passages de phase à valider ({passages.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {passages.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune demande en attente.</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {passages.map((d) => (
              <li key={d.id} className="flex flex-col gap-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={`/projets/${d.projet.id}/gouvernance`} className="font-medium hover:underline">{d.projet.code} · {d.projet.nom}</Link>
                    <p className="text-sm">
                      {LIBELLE_PHASE[d.phaseDepart]} → <strong>{d.phaseCible ? LIBELLE_PHASE[d.phaseCible] : "Archivage"}</strong>
                    </p>
                    <p className="text-xs text-muted-foreground">Soumise par {d.demandeur} le {formaterDate(d.soumiseLe)}</p>
                  </div>
                  {d.phaseDepart === "CADRAGE" && <Badge variant="warning">Fige la référence</Badge>}
                  {d.phaseDepart === "CLOTURE" && <Badge variant="outline">Archive le projet</Badge>}
                </div>
                {d.commentaireDemandeur && <p className="rounded-md bg-muted/50 p-2 text-sm">« {d.commentaireDemandeur} »</p>}
                {!d.pretActuel && (
                  <Alert variant="erreur">
                    <CircleAlert aria-hidden />
                    <p>Les conditions ne sont plus toutes réunies depuis la soumission : la demande ne peut qu&apos;être refusée.</p>
                  </Alert>
                )}
                <CriteresGate criteres={d.criteresActuels} />
                {d.demandeurId === moi ? (
                  <p className="text-sm text-muted-foreground">Vous êtes l&apos;auteur de cette demande : elle doit être décidée par une autre personne.</p>
                ) : (
                  <FormDecision action={actionDeciderPassage} demandeId={d.id} peutApprouver={d.pretActuel} />
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function DemandesChangement({ changements, moi }: { changements: DecisionsEnAttente["changements"]; moi: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Demandes de changement ({changements.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {changements.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune demande en attente.</p>
        ) : (
          <ul className="flex flex-col gap-6">
            {changements.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{c.titre}</p>
                    <Link href={`/projets/${c.projet.id}/gouvernance`} className="text-sm hover:underline">{c.projet.code} · {c.projet.nom}</Link>
                    <p className="text-xs text-muted-foreground">Soumise par {c.demandeur} le {formaterDate(c.soumiseLe)}</p>
                  </div>
                  <Badge variant="outline">{LIBELLE_TYPE_CHANGEMENT[c.type]}</Badge>
                </div>
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs text-muted-foreground">Référence actuelle</dt><dd>{c.avantTexte}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Valeur demandée</dt><dd className="font-medium">{c.apresTexte}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Justification</dt><dd>{c.justification}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Impacts</dt><dd>{c.impacts}</dd></div>
                </dl>
                {c.demandeurId === moi ? (
                  <p className="text-sm text-muted-foreground">Vous êtes l&apos;auteur de cette demande.</p>
                ) : (
                  <FormDecision action={actionDeciderChangement} demandeId={c.id} />
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
