import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Role } from "@/domain";
import { exigerPermission } from "@/server/access/session";
import { obtenirOptionsSTB } from "@/server/services/parcours";
import { PageHeader } from "@/components/page-header";
import { FormulaireNouveauBesoinSTB } from "@/components/parcours/formulaire-stb";

export const metadata: Metadata = { title: "Nouveau projet (STB)" };

export default async function Page() {
  const session = await exigerPermission("stb.creer");
  const opts = await obtenirOptionsSTB(session);
  const estPorteurExterne = session.utilisateur.role === Role.PORTEUR_PROJET;

  return (
    <>
      <Link
        href={estPorteurExterne ? "/porteur" : "/projets"}
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {estPorteurExterne ? "Retour à mes projets" : "Retour aux projets"}
      </Link>
      <PageHeader
        titre="Nouveau projet (STB)"
        description="Tout projet démarre par sa Spécification Technique de Besoin (STB). En créant ce dossier, vous en devenez le porteur de projet et le seul autorisé à modifier cette STB."
      />
      <FormulaireNouveauBesoinSTB
        cellules={opts.cellules}
        programmes={opts.programmes}
        modeles={opts.modeles}
        demandeurNom={opts.demandeurNom}
        peutChoisirSuiveur={opts.peutChoisirSuiveur}
      />
    </>
  );
}
