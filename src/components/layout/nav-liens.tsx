"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarRange,
  CheckCheck,
  Clock,
  Columns3,
  Eye,
  FileCheck2,
  FilePlus2,
  FileStack,
  FlaskConical,
  FolderKanban,
  FolderTree,
  Gavel,
  LayoutDashboard,
  ListChecks,
  Plus,
  ScrollText,
  Shapes,
  UserCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { IconeNavigation, SectionNavigation } from "@/config/navigation";
import { cn } from "@/lib/utils";

const ICONES: Record<IconeNavigation, LucideIcon> = {
  taches: ListChecks,
  temps: Clock,
  livrables: FileStack,
  projets: FolderKanban,
  nouveau: Plus,
  besoin: FilePlus2,
  essais: FlaskConical,
  valider: CheckCheck,
  tableauBord: LayoutDashboard,
  portefeuille: FolderTree,
  kanban: Columns3,
  roadmap: CalendarRange,
  tempsBudget: Wallet,
  decisions: Gavel,
  suiveurs: UserCheck,
  administratif: FileCheck2,
  porteur: Eye,
  audit: ScrollText,
  utilisateurs: Users,
  referentiels: BookOpen,
  modeles: Shapes,
};

/** Entrée active = correspondance la plus longue (évite d'allumer /projets sur /projets/nouveau). */
function hrefActif(pathname: string, sections: SectionNavigation[]): string | null {
  const hrefs = sections.flatMap((s) => s.entrees.map((e) => e.href));
  return (
    hrefs
      .filter((h) => pathname === h || pathname.startsWith(`${h}/`))
      .sort((a, b) => b.length - a.length)[0] ?? null
  );
}

export function NavLiens({ sections, onNavigate }: { sections: SectionNavigation[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const actif = hrefActif(pathname, sections);
  return (
    <nav aria-label="Navigation principale" className="flex flex-col gap-6">
      {sections.map((section) => (
        <div key={section.titre}>
          <p className="px-3 pb-1.5 text-xs font-medium text-sidebar-muted">
            {section.titre}
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.entrees.map((e) => {
              const Icone = ICONES[e.icone];
              const courant = e.href === actif;
              return (
                <li key={e.href}>
                  <Link
                    href={e.href}
                    onClick={onNavigate}
                    aria-current={courant ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent/70 hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                      courant && "bg-card font-medium text-primary shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-border/70",
                    )}
                  >
                    <Icone className={cn("size-4 shrink-0", courant ? "text-primary" : "text-sidebar-muted")} aria-hidden />
                    {e.libelle}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
