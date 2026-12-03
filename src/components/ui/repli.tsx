import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Section repliable (formulaires secondaires) : <details> natif, accessible sans JavaScript. */
export function Repli({ titre, children, ouvert = false, className }: { titre: ReactNode; children: ReactNode; ouvert?: boolean; className?: string }) {
  return (
    <details open={ouvert} className={cn("group rounded-xl border bg-card", className)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-5 py-3.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {titre}
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t px-5 py-4">{children}</div>
    </details>
  );
}
