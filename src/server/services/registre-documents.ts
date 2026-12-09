import "server-only";
import { Role, type Id } from "@/domain";
import { construireRegistreDocuments, type EntreeRegistre } from "@/lib/documents/registre";
import { AccesRefuseError, type Session } from "@/server/access/session";
import { obtenirParcoursProjet } from "./parcours";
import { listerProjetsVisibles } from "./projets";

export interface RegistreProjet {
  projetId: Id;
  code: string;
  nom: string;
  entrees: EntreeRegistre[];
  /** Le porteur n'a pas accès à l'onglet Administratif & Marché. */
  ongletMarcheVisible: boolean;
}

export async function obtenirRegistreProjet(session: Session, projetId: Id): Promise<RegistreProjet> {
  const vue = await obtenirParcoursProjet(session, projetId);
  return {
    projetId: vue.projet.id,
    code: vue.projet.code,
    nom: vue.projet.nom,
    entrees: construireRegistreDocuments(vue.parcours, {
      completionFiche: vue.completionFiche.pourcentage,
      peutTelechargerFiche: vue.droitsParcours.peutTelechargerFicheDescriptive,
    }),
    ongletMarcheVisible: session.utilisateur.role !== Role.PORTEUR_PROJET,
  };
}

/** Registres de tous les projets visibles par l'utilisateur (ordre des codes projet). */
export async function listerRegistresVisibles(session: Session): Promise<RegistreProjet[]> {
  const projets = await listerProjetsVisibles(session);
  const registres: RegistreProjet[] = [];
  for (const p of projets) {
    try {
      registres.push(await obtenirRegistreProjet(session, p.id));
    } catch (e) {
      if (!(e instanceof AccesRefuseError)) throw e;
    }
  }
  return registres;
}
