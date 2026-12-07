import { LIBELLE_PHASE } from "@/domain";
import type { LivrableProjetVue } from "@/server/services/projet/livrables-projet";
import { actionRejeterLivrable, actionValiderLivrable } from "@/app/(app)/projets/actions";
import { BoutonAction, Champ, Formulaire } from "@/components/formulaire";
import { StatutLivrableBadge } from "@/components/cellule/statut-livrable-badge";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";
import { formaterDate } from "@/lib/utils";

const taille = (o: number) => (o > 1024 * 1024 ? `${(o / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(o / 1024))} Ko`);

/** Livrable avec historique des versions et, si permis, validation / rejet motivé. */
export function CarteLivrable({ l, afficherProjet = false }: { l: LivrableProjetVue; afficherProjet?: boolean }) {
  const derniere = l.versions[0];
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{l.titre}</p>
            {l.validationAdministrative && <Badge variant="warning">Validation administrative</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">
            {afficherProjet && `${l.projet.nom} · `}
            {l.type} · responsable : {l.responsable}
            {l.tache && ` · tâche : ${l.tache}`}
            {l.requisPourPhase && ` · exigé pour sortir de ${LIBELLE_PHASE[l.requisPourPhase]}`}
          </p>
        </div>
        <StatutLivrableBadge statut={l.statut} />
      </div>
      {derniere && (
        <p className="text-sm">
          Version {derniere.numero} : <span className="font-medium">{derniere.nomFichier}</span>{" "}
          <span className="text-muted-foreground">({taille(derniere.tailleOctets)}, déposée le {formaterDate(derniere.deposeLe)} par {derniere.deposePar})</span>
          {derniere.commentaire && <span className="mt-0.5 block text-xs text-muted-foreground">« {derniere.commentaire} »</span>}
        </p>
      )}
      {l.statut === "REJETE" && l.motifRejet && <p className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">Motif du rejet : {l.motifRejet}</p>}
      {l.raisonNonValidable && <p className="text-xs text-amber-800">{l.raisonNonValidable}</p>}
      {l.validable && (
        <div className="grid gap-2 md:grid-cols-[auto_1fr] md:items-start">
          <BoutonAction action={actionValiderLivrable} champs={{ projetId: l.projet.id, livrableId: l.id }} libelle="Valider" variante="default" />
          <Repli titre="Rejeter avec un motif">
            <Formulaire action={actionRejeterLivrable} libelle="Rejeter" variante="destructive" taille="sm" champsCaches={{ projetId: l.projet.id, livrableId: l.id }}>
              <Champ id={`motif-${l.id}`} libelle="Ce qui doit être corrigé">
                <Textarea id={`motif-${l.id}`} name="motif" required minLength={10} className="min-h-16" />
              </Champ>
            </Formulaire>
          </Repli>
        </div>
      )}
      {l.versions.length > 1 && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Historique ({l.versions.length} versions)</summary>
          <ul className="mt-1 list-disc pl-5">
            {l.versions.map((v) => (
              <li key={v.id}>v{v.numero} · {v.nomFichier} · {formaterDate(v.deposeLe)} · {v.deposePar}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
