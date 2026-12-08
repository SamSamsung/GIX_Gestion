import type { Metadata } from "next";
import { CheckCircle2, CircleAlert, Clock, Lock } from "lucide-react";
import { LIBELLE_PHASE } from "@/domain";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { LIBELLE_STATUT_DEMANDE, LIBELLE_TYPE_CHANGEMENT, obtenirGouvernance } from "@/server/services/projet/gouvernance";
import { actionSupprimerProjet } from "@/app/(app)/admin/actions";
import { actionDeciderPassage } from "@/app/(app)/macro/actions";
import {
  actionAnnulerPassage,
  actionCocher,
  actionModifierFiche,
  actionSoumettreChangement,
  actionSoumettrePassage,
  actionValiderPassageDirect,
} from "../../actions";
import { BoutonAction, Champ, Formulaire } from "@/components/formulaire";
import { CriteresGate } from "@/components/projet/criteres-gate";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";
import { formaterDate, formaterMontant } from "@/lib/utils";

export const metadata: Metadata = { title: "Gouvernance" };

const enEuros = (c: number | null) => (c === null ? "" : String(c / 100));

function ChampsCommunsChangement({ prefixe }: { prefixe: string }) {
  return (
    <>
      <Champ id={`${prefixe}-titre`} libelle="Titre de la demande">
        <Input id={`${prefixe}-titre`} name="titre" required minLength={5} />
      </Champ>
      <Champ id={`${prefixe}-just`} libelle="Justification">
        <Textarea id={`${prefixe}-just`} name="justification" required minLength={15} />
      </Champ>
      <Champ id={`${prefixe}-imp`} libelle="Impacts (délai, coût, risques)">
        <Textarea id={`${prefixe}-imp`} name="impacts" required minLength={10} className="min-h-16" />
      </Champ>
    </>
  );
}

export default async function PageGouvernance({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("projet.lire");
  const { id } = await params;
  const g = await ouAccesRefuse(() => obtenirGouvernance(session, id));
  const { projet, droits, evaluation: ev } = g;
  const ref = projet.reference;
  const fige = ref !== null;
  const enAttente = g.demandeEnCours !== null;
  const peutFiche = droits["projet.modifier"] && !enAttente;
  const peutBudget = droits["budget.modifier"];
  const budgetVerrouille = fige || !peutBudget;
  const actif = projet.statut === "ACTIF";

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Gate courant : soumission par la cellule, validation par le suiveur du projet */}
      {actif && (
        <Card>
          <CardHeader>
            <CardTitle>
              Passage {ev.cible === "Archivage" ? "à l'archivage" : `en ${ev.cible}`}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Conditions de sortie de la phase {LIBELLE_PHASE[ev.phase]}, définies par le modèle du projet. Validation par le suiveur du projet.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            {g.demandeEnCours ? (
              <Alert variant="info">
                <Clock aria-hidden />
                <div className="flex-1">
                  <p>
                    <strong>Demande en attente de décision</strong>, soumise le {formaterDate(g.demandeEnCours.soumiseLe)} par {g.demandeEnCours.demandeur}. La fiche et la checklist sont verrouillées d&apos;ici la décision.
                  </p>
                  {droits["gate.soumettre"] && g.demandeEnCours.demandeurId === session.utilisateur.id && (
                    <div className="mt-2">
                      <BoutonAction action={actionAnnulerPassage} champs={{ projetId: id, demandeId: g.demandeEnCours.id }} libelle="Annuler la demande" confirmation="Annuler la demande de passage ?" />
                    </div>
                  )}
                </div>
              </Alert>
            ) : ev.pret ? (
              <Alert variant="succes">
                <CheckCircle2 aria-hidden />
                <p>Toutes les conditions sont réunies.</p>
              </Alert>
            ) : (
              <Alert variant="erreur">
                <CircleAlert aria-hidden />
                <p>{ev.message}</p>
              </Alert>
            )}

            <CriteresGate criteres={ev.criteres} base={`/projets/${id}`} />

            {ev.checklist.length > 0 && droits["projet.modifier"] && !enAttente && (
              <div className="rounded-md border p-3">
                <p className="mb-2 text-sm font-medium">Checklist de la phase</p>
                <ul className="flex flex-col gap-2">
                  {ev.checklist.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span>
                        {i.libelle}
                        <span className="block text-xs text-muted-foreground">{i.aide}</span>
                      </span>
                      <BoutonAction
                        action={actionCocher}
                        champs={{ projetId: id, itemId: i.id, coche: i.coche ? "non" : "oui" }}
                        libelle={i.coche ? "Décocher" : "Marquer comme fait"}
                        variante={i.coche ? "ghost" : "outline"}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Si une demande est soumise et que l'utilisateur est le Suiveur (et pas l'auteur) : il peut décider directement ici */}
            {droits["gate.valider"] && g.demandeEnCours && g.demandeEnCours.demandeurId !== session.utilisateur.id && (
              <div className="rounded-lg border bg-muted/30 p-4">
                <p className="mb-2 text-sm font-semibold">Décision du suiveur sur cette demande</p>
                <Formulaire action={actionDeciderPassage} libelle="Enregistrer la décision" taille="sm" champsCaches={{ demandeId: g.demandeEnCours.id }}>
                  <fieldset>
                    <legend className="mb-1.5 text-sm font-medium">Décision</legend>
                    <div className="flex flex-wrap gap-4 text-sm">
                      <label className="flex items-center gap-2">
                        <input type="radio" name="decision" value="APPROUVER" required disabled={!ev.pret} className="accent-primary" /> Approuver
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="radio" name="decision" value="REFUSER" required className="accent-primary" /> Refuser
                      </label>
                    </div>
                  </fieldset>
                  <Champ id={`dec-${g.demandeEnCours.id}`} libelle="Commentaire" aide="Obligatoire en cas de refus (10 caractères minimum).">
                    <Textarea id={`dec-${g.demandeEnCours.id}`} name="commentaire" className="min-h-16" />
                  </Champ>
                </Formulaire>
              </div>
            )}

            {/* Si aucune demande en cours et toutes conditions réunies */}
            {!enAttente && ev.pret && (droits["gate.valider"] ? (
              <Formulaire
                action={actionValiderPassageDirect}
                libelle={`Valider le passage ${ev.cible === "Archivage" ? "à l'archivage" : `en ${ev.cible}`}`}
                champsCaches={{ projetId: id }}
              >
                <Champ id="g-com-dir" libelle="Commentaire de validation" optionnel>
                  <Textarea id="g-com-dir" name="commentaire" className="min-h-16" />
                </Champ>
              </Formulaire>
            ) : droits["gate.soumettre"] ? (
              <Formulaire
                action={actionSoumettrePassage}
                libelle={`Soumettre le passage ${ev.cible === "Archivage" ? "à l'archivage" : `en ${ev.cible}`}`}
                champsCaches={{ projetId: id }}
              >
                <Champ id="g-com" libelle="Commentaire pour le suiveur de projet" optionnel>
                  <Textarea id="g-com" name="commentaire" className="min-h-16" />
                </Champ>
              </Formulaire>
            ) : null)}

            {ev.phase === "CADRAGE" && (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Lock className="size-3.5" aria-hidden /> À la validation de ce gate, la référence (périmètre, budget, dates) sera figée.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* 2. Fiche projet */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fiche projet</CardTitle>
          {fige && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Lock className="size-4" aria-hidden /> Référence figée : périmètre, budget total et dates se modifient par une demande de changement (ci-dessous).
            </p>
          )}
        </CardHeader>
        <CardContent>
          {peutFiche ? (
            <Formulaire
              action={actionModifierFiche}
              libelle="Enregistrer la fiche"
              champsCaches={{
                projetId: id,
                ...(fige ? { perimetre: projet.perimetre, dateDebut: projet.dateDebut ?? "", dateFin: projet.dateFin ?? "" } : {}),
                ...(budgetVerrouille ? { budgetTotal: enEuros(projet.budgetTotal) } : {}),
              }}
            >
              <div className="grid gap-4 md:grid-cols-2">
                <Champ id="f-nom" libelle="Nom" className="md:col-span-2">
                  <Input id="f-nom" name="nom" defaultValue={projet.nom} required minLength={3} />
                </Champ>
                <Champ id="f-desc" libelle="Description" optionnel className="md:col-span-2">
                  <Textarea id="f-desc" name="description" defaultValue={projet.description} className="min-h-16" />
                </Champ>
                <Champ id="f-obj" libelle="Objectifs">
                  <Textarea id="f-obj" name="objectifs" defaultValue={projet.objectifs} />
                </Champ>
                <Champ id="f-ben" libelle="Bénéficiaires">
                  <Textarea id="f-ben" name="beneficiaires" defaultValue={projet.beneficiaires} />
                </Champ>
                <Champ id="f-per" libelle="Périmètre" aide={fige ? "Figé : demande de changement." : undefined}>
                  <Textarea id="f-per" name={fige ? undefined : "perimetre"} defaultValue={projet.perimetre} disabled={fige} />
                </Champ>
                <Champ id="f-hors" libelle="Hors périmètre">
                  <Textarea id="f-hors" name="horsPerimetre" defaultValue={projet.horsPerimetre} />
                </Champ>
                <Champ id="f-hyp" libelle="Hypothèses et contraintes" className="md:col-span-2">
                  <Textarea id="f-hyp" name="hypothesesContraintes" defaultValue={projet.hypothesesContraintes} />
                </Champ>
                <Champ id="f-deb" libelle="Date de début">
                  <Input id="f-deb" type="date" name={fige ? undefined : "dateDebut"} defaultValue={projet.dateDebut ?? ""} disabled={fige} />
                </Champ>
                <Champ id="f-fin" libelle="Date de fin">
                  <Input id="f-fin" type="date" name={fige ? undefined : "dateFin"} defaultValue={projet.dateFin ?? ""} disabled={fige} />
                </Champ>
                <Champ
                  id="f-bud"
                  libelle="Budget total (€)"
                  aide={
                    fige
                      ? "Figé : demande de changement."
                      : !peutBudget
                        ? "Réservé au suiveur du projet et au chef de cellule."
                        : undefined
                  }
                >
                  <Input
                    id="f-bud"
                    name={budgetVerrouille ? undefined : "budgetTotal"}
                    inputMode="decimal"
                    defaultValue={enEuros(projet.budgetTotal)}
                    disabled={budgetVerrouille}
                  />
                </Champ>
              </div>
            </Formulaire>
          ) : (
            <>
              {enAttente && droits["projet.modifier"] && <p className="mb-3 text-sm text-muted-foreground">Fiche verrouillée pendant l&apos;examen de la demande de passage.</p>}
              <dl className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
                {[
                  ["Objectifs", projet.objectifs],
                  ["Bénéficiaires", projet.beneficiaires],
                  ["Périmètre", projet.perimetre],
                  ["Hors périmètre", projet.horsPerimetre],
                  ["Hypothèses et contraintes", projet.hypothesesContraintes],
                  ["Dates", projet.dateDebut ? `${formaterDate(projet.dateDebut)} → ${formaterDate(projet.dateFin)}` : ""],
                  ["Budget total", projet.budgetTotal !== null ? formaterMontant(projet.budgetTotal) : ""],
                ].map(([l, v]) => (
                  <div key={l}>
                    <dt className="text-xs text-muted-foreground">{l}</dt>
                    <dd className="whitespace-pre-line">{v || <span className="text-muted-foreground">Non renseigné</span>}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </CardContent>
      </Card>

      {/* 3. Référence et demandes de changement */}
      {droits["changement.lire"] && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Référence et demandes de changement</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {ref ? (
              <dl className="grid gap-3 rounded-md bg-muted/50 p-3 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-muted-foreground">Budget de référence</dt><dd className="font-medium">{formaterMontant(ref.budgetTotal)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Début</dt><dd className="font-medium">{formaterDate(ref.dateDebut)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Fin</dt><dd className="font-medium">{formaterDate(ref.dateFin)}</dd></div>
                <div className="sm:col-span-4"><dt className="text-xs text-muted-foreground">Périmètre</dt><dd>{ref.perimetre}</dd></div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">La référence sera figée à la validation du passage en Planification. D&apos;ici là, la fiche se modifie directement.</p>
            )}

            {ref && droits["changement.soumettre"] && (
              <div className={`grid gap-3 ${peutBudget ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
                <Repli titre="Changer le périmètre">
                  <Formulaire action={actionSoumettreChangement} libelle="Soumettre" taille="sm" reinitialiser champsCaches={{ projetId: id, type: "PERIMETRE" }}>
                    <ChampsCommunsChangement prefixe="cp" />
                    <Champ id="cp-val" libelle="Nouveau périmètre">
                      <Textarea id="cp-val" name="perimetre" defaultValue={ref.perimetre} required minLength={10} />
                    </Champ>
                  </Formulaire>
                </Repli>
                {peutBudget && (
                  <Repli titre="Changer le budget">
                    <Formulaire action={actionSoumettreChangement} libelle="Soumettre" taille="sm" reinitialiser champsCaches={{ projetId: id, type: "BUDGET" }}>
                      <ChampsCommunsChangement prefixe="cb" />
                      <Champ id="cb-val" libelle="Nouveau budget total (€)">
                        <Input id="cb-val" name="budgetTotal" inputMode="decimal" required defaultValue={enEuros(ref.budgetTotal)} />
                      </Champ>
                    </Formulaire>
                  </Repli>
                )}
                <Repli titre="Changer une date clé">
                  <Formulaire action={actionSoumettreChangement} libelle="Soumettre" taille="sm" reinitialiser champsCaches={{ projetId: id, type: "DATE_CLE" }}>
                    <ChampsCommunsChangement prefixe="cd" />
                    <Champ id="cd-cible" libelle="Date concernée">
                      <Select id="cd-cible" name="cible">
                        <option value="DATE_DEBUT">Date de début ({formaterDate(ref.dateDebut)})</option>
                        <option value="DATE_FIN">Date de fin ({formaterDate(ref.dateFin)})</option>
                        {g.jalonsCles.length > 0 && <option value="JALON">Jalon clé (choisir ci-dessous)</option>}
                      </Select>
                    </Champ>
                    {g.jalonsCles.length > 0 && (
                      <Champ id="cd-jalon" libelle="Jalon clé" optionnel>
                        <Select id="cd-jalon" name="jalonId">
                          <option value="">—</option>
                          {g.jalonsCles.map((j) => <option key={j.id} value={j.id}>{j.nom} ({formaterDate(j.datePrevue)})</option>)}
                        </Select>
                      </Champ>
                    )}
                    <Champ id="cd-date" libelle="Nouvelle date">
                      <Input id="cd-date" type="date" name="date" required />
                    </Champ>
                  </Formulaire>
                </Repli>
              </div>
            )}

            {g.changements.length > 0 && (
              <ul className="divide-y rounded-md border">
                {g.changements.map((c) => (
                  <li key={c.id} className="flex flex-col gap-1 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{c.titre}</span>
                      <span className="flex gap-2">
                        <Badge variant="outline">{LIBELLE_TYPE_CHANGEMENT[c.type]}</Badge>
                        <Badge variant={c.statut === "APPROUVEE" ? "success" : c.statut === "REFUSEE" ? "danger" : c.statut === "SOUMISE" ? "warning" : "secondary"}>{LIBELLE_STATUT_DEMANDE[c.statut]}</Badge>
                      </span>
                    </div>
                    <p className="text-muted-foreground">
                      <span className="line-through">{c.avantTexte}</span> → <span className="text-foreground">{c.apresTexte}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {c.demandeur}, le {formaterDate(c.soumiseLe)}
                      {c.decideur && ` · décision de ${c.decideur} le ${formaterDate(c.decideeLe)}`}
                      {c.commentaireDecision && ` : « ${c.commentaireDecision} »`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* 4. Historique des gates */}
      {g.historique.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Historique des passages de phase</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {g.historique.map((d) => (
                <li key={d.id} className="py-2 text-sm first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {LIBELLE_PHASE[d.phaseDepart]} → {d.phaseCible ? LIBELLE_PHASE[d.phaseCible] : "Archivage"}
                    </span>
                    <Badge variant={d.statut === "APPROUVEE" ? "success" : d.statut === "REFUSEE" ? "danger" : "secondary"}>{LIBELLE_STATUT_DEMANDE[d.statut]}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Demandé par {d.demandeur} le {formaterDate(d.soumiseLe)}
                    {d.decideur && ` · ${d.decideur} le ${formaterDate(d.decideeLe)}`}
                    {d.commentaireDecision && ` : « ${d.commentaireDecision} »`}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      {droits["projet.supprimer"] && (
        <Repli titre="Supprimer le projet (chef de département)">
          <Formulaire action={actionSupprimerProjet} libelle="Supprimer définitivement des vues" variante="destructive" taille="sm" champsCaches={{ projetId: id }}>
            <p className="text-sm text-muted-foreground">Suppression logique : le projet disparaît de toutes les vues mais reste dans le journal d&apos;audit.</p>
            <Champ id="sup-motif" libelle="Motif">
              <Textarea id="sup-motif" name="motif" required minLength={10} className="min-h-16" />
            </Champ>
          </Formulaire>
        </Repli>
      )}
    </div>
  );
}
