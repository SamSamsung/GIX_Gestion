import { ClipboardList } from "lucide-react";
import {
  LIBELLE_STATUT_TEST_OBJECTIF,
  StatutTestObjectif,
  type CritereTestObjectif,
  type SyntheseEssais,
} from "@/domain";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formaterDate } from "@/lib/utils";

const VARIANTE_STATUT: Record<StatutTestObjectif, "success" | "danger" | "secondary" | "outline"> = {
  [StatutTestObjectif.CONFORME]: "success",
  [StatutTestObjectif.NON_CONFORME]: "danger",
  [StatutTestObjectif.NON_APPLICABLE]: "secondary",
  [StatutTestObjectif.NON_TESTE]: "outline",
};

export function ResultatsTestsObjectifs({
  tests,
  synthese,
  titre = "Résultats des tests objectifs (réalisés par la cellule)",
  sousTitre = "Ces tests techniques sont réalisés par la cellule : vous n'avez pas à les refaire. Consultez leurs résultats ci-dessous avant de répondre uniquement au test subjectif.",
  className,
}: {
  tests: readonly CritereTestObjectif[];
  synthese: SyntheseEssais["objectifs"];
  titre?: string;
  sousTitre?: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="size-4 text-primary" aria-hidden /> {titre}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              {synthese.testes}/{synthese.total} testés
            </Badge>
            {synthese.conformes > 0 && (
              <Badge variant="success">{synthese.conformes} conforme(s)</Badge>
            )}
            {synthese.nonConformes > 0 && (
              <Badge variant="danger">{synthese.nonConformes} non conforme(s)</Badge>
            )}
            {synthese.tauxConformite !== null && (
              <Badge variant="outline">{synthese.tauxConformite} %</Badge>
            )}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{sousTitre}</p>
      </CardHeader>
      <CardContent>
        {tests.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun test objectif n&apos;a encore été enregistré par la cellule.
          </p>
        ) : (
          <ul className="divide-y">
            {tests.map((t) => (
              <li key={t.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {t.code} · {t.intitule}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={VARIANTE_STATUT[t.statut]}>
                      {LIBELLE_STATUT_TEST_OBJECTIF[t.statut]}
                    </Badge>
                    {t.testeLe && (
                      <span className="text-xs text-muted-foreground">
                        Testé le {formaterDate(t.testeLe)}
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Attendu : {t.cibleAttendue || "—"} · Méthode : {t.methode || "—"}
                </p>
                {(t.resultatMesure.trim() || t.commentaire.trim()) && (
                  <div className="mt-2 rounded-md bg-muted/40 px-3 py-2 text-xs">
                    {t.resultatMesure.trim() && (
                      <p>
                        <span className="font-medium">Résultat mesuré :</span> {t.resultatMesure}
                      </p>
                    )}
                    {t.commentaire.trim() && (
                      <p className="mt-0.5 text-muted-foreground">
                        <span className="font-medium text-foreground">Commentaire cellule :</span>{" "}
                        {t.commentaire}
                      </p>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
