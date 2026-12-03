import { AlertTriangle } from "lucide-react";
import { formaterDate, cn } from "@/lib/utils";

export function Echeance({
  date,
  enRetard,
  className,
  sansPrefixe = false,
}: {
  date: string | null;
  enRetard: boolean;
  className?: string;
  sansPrefixe?: boolean;
}) {
  if (!date) return <span className={cn("text-muted-foreground", className)}>Sans échéance</span>;
  return (
    <span className={cn("inline-flex items-center gap-1", enRetard && "font-medium text-red-700", className)}>
      {enRetard && <AlertTriangle className="size-3.5" aria-hidden />}
      {enRetard ? "En retard · " : sansPrefixe ? "" : "Échéance "}
      {formaterDate(date)}
    </span>
  );
}
