import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Role } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { obtenirOptionsSTB } from "@/server/services/parcours";
import { PageHeader } from "@/components/page-header";
import { FormulaireNouveauBesoinSTB } from "@/components/parcours/formulaire-stb";

export const metadata: Metadata = { title: "Déposer un besoin (STB)" };

export default async function PageNouveauBesoinSTB() {
  const session = await exigerPermission("stb.creer");
  const opts = await obtenirOptionsSTB(session);
  const estPorteurExterne = session.utilisateur.role === Role.PORTEUR_PROJET;

  return (
    <>
      <Link href={estPorteurExterne ? "/porteur" : "/projets"} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {estPorteurExterne ? "Retour à mes projets" : "Retour aux projets"}
      </Link>
      <PageHeader
        titre="Déposer un nouveau besoin (STB)"
        description="Remplissez la Spécification Technique de Besoin. L'aperçu se met à jour en direct et le document est téléchargeable en PDF ou LibreOffice."
      />
      <FormulaireNouveauBesoinSTB
        cellules={opts.cellules}
        programmes={opts.programmes}
        modeles={opts.modeles}
        demandeurNom={opts.demandeurNom}
      />
    </>
  );
}
