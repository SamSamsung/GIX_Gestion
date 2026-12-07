import type { ReactNode } from "react";
import type { ContexteUtilisateur, Utilisateur } from "@/domain";
import { navigationPour } from "@/config/navigation";
import { Logo } from "./logo";
import { MenuMobile } from "./menu-mobile";
import { MenuUtilisateur } from "./menu-utilisateur";
import { NavLiens } from "./nav-liens";

export function AppShell({ utilisateur, contexte, nonLues, children }: { utilisateur: Utilisateur; contexte: ContexteUtilisateur; nonLues: number; children: ReactNode }) {
  const sections = navigationPour(contexte);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow"
      >
        Aller au contenu
      </a>
      <aside className="hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex lg:flex-col">
        <div className="sticky top-0 flex h-dvh flex-col gap-8 overflow-y-auto p-4">
          <div className="px-1 pt-1">
            <Logo />
          </div>
          <NavLiens sections={sections} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-card/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <MenuMobile sections={sections} />
            <span className="lg:hidden">
              <Logo />
            </span>
          </div>
          <MenuUtilisateur utilisateur={utilisateur} nonLues={nonLues} />
        </header>
        <main id="contenu" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
