"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import type { SectionNavigation } from "@/config/navigation";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "./logo";
import { NavLiens } from "./nav-liens";

export function MenuMobile({ sections }: { sections: SectionNavigation[] }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <Sheet open={ouvert} onOpenChange={setOuvert}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Ouvrir le menu">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent className="bg-sidebar p-4 text-sidebar-foreground">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">Navigation principale de l&apos;application</SheetDescription>
        <div className="mb-6 px-1">
          <Logo />
        </div>
        <NavLiens sections={sections} onNavigate={() => setOuvert(false)} />
      </SheetContent>
    </Sheet>
  );
}
