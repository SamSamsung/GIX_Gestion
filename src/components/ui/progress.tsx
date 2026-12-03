import { cn } from "@/lib/utils";

export function Progress({ valeur, className, libelle }: { valeur: number; className?: string; libelle?: string }) {
  const v = Math.max(0, Math.min(100, valeur));
  return (
    <div
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={libelle ?? "Avancement"}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div className={cn("h-full rounded-full transition-all", v === 100 ? "bg-emerald-600" : "bg-primary")} style={{ width: `${v}%` }} />
    </div>
  );
}
