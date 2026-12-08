"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function OngletsProjet({ base, onglets }: { base: string; onglets: { href: string; libelle: string; alerte?: boolean }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections du projet" className="-mx-4 mb-6 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1">
        {onglets.map((o) => {
          const href = `${base}${o.href}`;
          const actif = o.href === "" ? pathname === base : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={o.href}>
              <Link
                href={href}
                aria-current={actif ? "page" : undefined}
                className={cn(
                  "relative inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition-colors",
                  actif ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {o.libelle}
                {o.alerte && <span className="size-2 rounded-full bg-amber-500" aria-label="(action attendue)" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
