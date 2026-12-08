"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BellRing, Lock } from "lucide-react";
import type {
  CategorieEvaluation,
  CritereEvaluation,
  EvaluationCellule,
  ReponseTestSubjectif,
  SyntheseFE,
} from "@/domain";
import type { DocumentModele } from "@/lib/documents/types";
import {
  actionCloturerCampagneSubjective,
  actionEnregistrerEvaluationCellule,
  actionOuvrirCampagneSubjective,
  actionSoumettreReponseSubjective,
} from "@/app/(app)/projets/parcours-actions";
import type { EtatAction } from "@/lib/etat-action";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FormulaireTestFE } from "./formulaire-test-fe";
import { SyntheseFePanel } from "./synthese-fe";

export function TestOperateurFeClient({
  projetId,
  nomProduit,
  statutCampagne,
  criteres,
  evaluationCellule,
  trigrammeDefaut,
  maReponse,
}: {
  projetId: string;
  nomProduit: string;
  statutCampagne: "NON_OUVERTE" | "OUVERTE" | "CLOTUREE";
  criteres: CritereEvaluation[];
  evaluationCellule: EvaluationCellule;
  trigrammeDefaut: string;
  maReponse: ReponseTestSubjectif | null;
}) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  return (
    <div className="flex flex-col gap-4">
      {notice && (
        <Alert variant={notice.type === "ok" ? "succes" : "erreur"}>
          <p>{notice.texte}</p>
        </Alert>
      )}
      <FormulaireTestFE
        mode="operateur"
        nomProduit={nomProduit}
        criteres={criteres}
        evaluationCellule={evaluationCellule}
        trigrammeInitial={maReponse?.trigramme || trigrammeDefaut}
        notesInitiales={maReponse?.notes ?? {}}
        observationsInitiales={maReponse?.observations ?? {}}
        remarquesInitiales={maReponse?.remarquesParCategorie ?? {}}
        avisGeneralInitial={maReponse?.avisGeneral ?? ""}
        pointsPositifsInitial={maReponse?.pointsPositifs ?? ""}
        pointsNegatifsInitial={maReponse?.pointsNegatifs ?? ""}
        recommandeInitial={maReponse?.recommande ?? true}
        dejaRepondu={Boolean(maReponse)}
        statutCampagne={statutCampagne}
        enCours={enCours}
        onSoumettreOperateur={(donnees) => {
          setNotice(null);
          startTransition(async () => {
            const res = await actionSoumettreReponseSubjective(projetId, donnees);
            if (res.statut === "succes") {
              setNotice({ type: "ok", texte: res.message ?? "Évaluation enregistrée." });
              router.refresh();
            } else {
              setNotice({ type: "err", texte: res.message ?? "Enregistrement impossible." });
            }
          });
        }}
      />
    </div>
  );
}

export function TestCelluleFeClient({
  projetId,
  nomProduit,
  modifiable,
  statutCampagne,
  criteres,
  evaluationCellule,
  trigrammeDefaut,
  syntheseFE,
  docFE,
}: {
  projetId: string;
  nomProduit: string;
  modifiable: boolean;
  statutCampagne: "NON_OUVERTE" | "OUVERTE" | "CLOTUREE";
  criteres: CritereEvaluation[];
  evaluationCellule: EvaluationCellule;
  trigrammeDefaut: string;
  syntheseFE: SyntheseFE;
  docFE: DocumentModele;
}) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  const executer = (fn: () => Promise<EtatAction>) => {
    setNotice(null);
    startTransition(async () => {
      const res = await fn();
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "Enregistré." });
        router.refresh();
      } else {
        setNotice({ type: "err", texte: res.message ?? "Erreur." });
      }
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {notice && (
        <Alert variant={notice.type === "ok" ? "succes" : "erreur"}>
          <p>{notice.texte}</p>
        </Alert>
      )}

      {modifiable && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <div className="text-sm">
              <p className="font-semibold">Campagne opérateurs</p>
              <p className="text-xs text-muted-foreground">
                {syntheseFE.nbCriteresNotesCellule} critère(s) évalué(s) par la cellule ·{" "}
                {syntheseFE.nbCriteresRestantsOperateurs} proposé(s) aux opérateurs.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {statutCampagne !== "OUVERTE" ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={enCours}
                  onClick={() => executer(() => actionOuvrirCampagneSubjective(projetId))}
                >
                  <BellRing className="size-4" aria-hidden /> Ouvrir et notifier les opérateurs
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={enCours}
                  onClick={() => executer(() => actionCloturerCampagneSubjective(projetId))}
                >
                  <Lock className="size-4" aria-hidden /> Clôturer les réponses
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <FormulaireTestFE
        mode="cellule"
        nomProduit={nomProduit}
        criteres={criteres}
        evaluationCellule={evaluationCellule}
        trigrammeInitial={trigrammeDefaut}
        notesInitiales={evaluationCellule?.notes ?? {}}
        observationsInitiales={evaluationCellule?.observations ?? {}}
        remarquesInitiales={(evaluationCellule?.remarquesParCategorie ?? {}) as Partial<Record<CategorieEvaluation, string>>}
        modifiable={modifiable}
        enCours={enCours}
        onEnregistrerCellule={(donnees) =>
          executer(() => actionEnregistrerEvaluationCellule(projetId, donnees))
        }
      />

      <SyntheseFePanel projetId={projetId} syntheseFE={syntheseFE} docFE={docFE} />
    </div>
  );
}
