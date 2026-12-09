"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCircle2, Send } from "lucide-react";
import type { QuestionTestSubjectif, ReponseTestSubjectif } from "@/domain";
import { actionSoumettreReponseSubjective } from "@/app/(app)/projets/parcours-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { FormulaireEtapes, type EtapeFormulaire } from "./formulaire-etapes";

export function FormulaireTestSubjectif({
  projetId,
  statutCampagne,
  questions,
  maReponse,
}: {
  projetId: string;
  statutCampagne: "NON_OUVERTE" | "OUVERTE" | "CLOTUREE";
  questions: QuestionTestSubjectif[];
  maReponse: ReponseTestSubjectif | null;
}) {
  const router = useRouter();
  const [enCours, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ type: "ok" | "err"; texte: string } | null>(null);

  const [notes, setNotes] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const q of questions) {
      initial[q.id] = maReponse?.notes[q.id] ?? 4;
    }
    return initial;
  });
  const [avisGeneral, setAvisGeneral] = useState(maReponse?.avisGeneral ?? "");
  const [pointsPositifs, setPointsPositifs] = useState(maReponse?.pointsPositifs ?? "");
  const [pointsNegatifs, setPointsNegatifs] = useState(maReponse?.pointsNegatifs ?? "");
  const [recommande, setRecommande] = useState(maReponse?.recommande ?? true);

  const estOuverte = statutCampagne === "OUVERTE";

  const soumettre = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    startTransition(async () => {
      const res = await actionSoumettreReponseSubjective(projetId, {
        notes,
        avisGeneral,
        pointsPositifs,
        pointsNegatifs,
        recommande,
      });
      if (res.statut === "succes") {
        setNotice({ type: "ok", texte: res.message ?? "Merci pour votre réponse." });
        router.refresh();
      } else {
        setNotice({ type: "err", texte: res.message ?? "Envoi impossible." });
      }
    });
  };

  const groupes = questions.reduce<{ categorie: string; questions: { q: QuestionTestSubjectif; idx: number }[] }[]>(
    (acc, q, idx) => {
      const g = acc.find((x) => x.categorie === q.categorie);
      if (g) g.questions.push({ q, idx });
      else acc.push({ categorie: q.categorie, questions: [{ q, idx }] });
      return acc;
    },
    [],
  );

  const etapes: EtapeFormulaire[] = [
    ...groupes.map(
      (g, gi): EtapeFormulaire => ({
        id: `groupe-${gi}`,
        titre: g.categorie || `Questions ${gi + 1}`,
        description: "Attribuez une note de 1 à 5 à chaque critère.",
        complete: g.questions.every(({ q }) => typeof notes[q.id] === "number"),
        contenu: (
          <>
            {g.questions.map(({ q, idx }) => (
              <div key={q.id} className="rounded-lg border p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Question {idx + 1} · {q.categorie}
                </p>
                <p className="mt-0.5 text-sm font-medium">{q.intitule}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">{q.echelleMinLibelle}</span>
                  <div className="flex gap-1.5" role="group" aria-label={q.categorie}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={!estOuverte}
                        onClick={() => setNotes((prev) => ({ ...prev, [q.id]: n }))}
                        className={cn(
                          "flex size-9 items-center justify-center rounded-md border text-sm font-semibold transition-colors",
                          notes[q.id] === n
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background hover:bg-muted",
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground">{q.echelleMaxLibelle}</span>
                </div>
              </div>
            ))}
          </>
        ),
      }),
    ),
    {
      id: "avis",
      titre: "Votre avis",
      description: "Ressenti global, points forts et axes d'amélioration.",
      complete: avisGeneral.trim() !== "",
      contenu: (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ts-avis">Avis général sur la solution testée</Label>
            <Textarea
              id="ts-avis"
              value={avisGeneral}
              disabled={!estOuverte}
              onChange={(e) => setAvisGeneral(e.target.value)}
              placeholder="Votre ressenti global sur l'usage quotidien…"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ts-pos">Points positifs</Label>
              <Textarea
                id="ts-pos"
                value={pointsPositifs}
                disabled={!estOuverte}
                onChange={(e) => setPointsPositifs(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ts-neg">Points à améliorer</Label>
              <Textarea
                id="ts-neg"
                value={pointsNegatifs}
                disabled={!estOuverte}
                onChange={(e) => setPointsNegatifs(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name="recommande"
                checked={recommande === true}
                disabled={!estOuverte}
                onChange={() => setRecommande(true)}
              />
              Je recommande le déploiement
            </label>
            <label className="flex items-center gap-2 font-medium">
              <input
                type="radio"
                name="recommande"
                checked={recommande === false}
                disabled={!estOuverte}
                onChange={() => setRecommande(false)}
              />
              Je ne recommande pas en l&apos;état
            </label>
          </div>
        </>
      ),
    },
  ];

  return (
    <FormulaireEtapes
      onSubmit={soumettre}
      className="xl:static"
      titre="Questionnaire de test subjectif (opérateurs)"
      sousTitre="Critères non couverts par les tests objectifs de la cellule. Passez d'une catégorie à l'autre avec la flèche."
      entete={
        <>
          {notice && (
            <Alert variant={notice.type === "ok" ? "succes" : "erreur"}>
              <p>{notice.texte}</p>
            </Alert>
          )}
          {maReponse && (
            <Alert variant="info">
              <CheckCircle2 className="size-4" aria-hidden />
              <p>
                Vous avez déjà soumis votre avis.{" "}
                {estOuverte
                  ? "Vous pouvez ajuster vos notes tant que la campagne est ouverte."
                  : "La campagne est désormais clôturée."}
              </p>
            </Alert>
          )}
        </>
      }
      etapes={etapes}
      actionFinale={
        estOuverte ? (
          <Button type="submit" size="sm" disabled={enCours}>
            <Send className="size-4" aria-hidden />
            {enCours ? "Envoi…" : maReponse ? "Mettre à jour mon avis" : "Envoyer mon évaluation"}
          </Button>
        ) : undefined
      }
    />
  );
}
