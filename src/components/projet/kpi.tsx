import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function Kpi({ libelle, valeur, detail, alerte, children }: { libelle: string; valeur: ReactNode; detail?: ReactNode; alerte?: boolean; children?: ReactNode }) {
  return (
    <Card className="gap-2 py-4">
      <CardContent className="flex flex-col gap-1">
        <p className="text-xs font-medium text-muted-foreground">{libelle}</p>
        <p className={cn("text-2xl font-semibold tabular-nums", alerte && "text-amber-700")}>{valeur}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
        {children}
      </CardContent>
    </Card>
  );
}
