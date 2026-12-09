import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { LIBELLE_PHASE, ORDRE_PHASES } from "@/domain";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirLivrablesProjet } from "@/server/services/projet/livrables-projet";
import { actionCreerLivrable } from "../../actions";
import { Champ, Formulaire } from "@/components/formulaire";
import { CarteLivrable } from "@/components/projet/carte-livrable";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RegistreDocuments } from "@/components/parcours/registre-documents";
import { obtenirRegistreProjet } from "@/server/services/registre-documents";
import { Input, Select } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";

export const metadata: Metadata = { title: "Documents du projet" };

export default async function PageLivrablesProjet({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("livrable.lire");
  const { id } = await params;
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "livrable.lire"));
  const droits = droitsSurProjet(session, projet);
  const [{ livrables, types, taches, personnes }, registre] = await Promise.all([
    obtenirLivrablesProjet(session, id),
    obtenirRegistreProjet(session, id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Documents officiels du projet</CardTitle>
          <p className="text-sm text-muted-foreground">
            Dans l&apos;ordre chronologique du parcours : besoin, administratif, essais puis synthèse. Chaque document se
            télécharge dès qu&apos;il est commencé.
          </p>
        </CardHeader>
        <CardContent>
          <RegistreDocuments registre={registre} />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">Pièces à déposer</h2>
        <p className="text-sm text-muted-foreground">
          Fichiers déposés et validés en dehors des documents générés (PV de recette, devis, note de cadrage…), exigés
          pour certaines validations de phase.
        </p>
      </div>
      {droits["projet.modifier"] && (
        <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter une pièce attendue</span>}>
          <Formulaire action={actionCreerLivrable} libelle="Ajouter" reinitialiser champsCaches={{ projetId: id }}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Champ id="nl-titre" libelle="Titre" className="sm:col-span-2">
                <Input id="nl-titre" name="titre" required minLength={3} />
              </Champ>
              <Champ id="nl-type" libelle="Type">
                <Select id="nl-type" name="typeLivrableId">
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.libelle}{t.validationAdministrative ? " (validation administrative)" : ""}
                    </option>
                  ))}
                </Select>
              </Champ>
              <Champ id="nl-resp" libelle="Responsable du dépôt">
                <Select id="nl-resp" name="responsableDepotId">{personnes.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}</Select>
              </Champ>
              <Champ id="nl-tache" libelle="Tâche liée" optionnel>
                <Select id="nl-tache" name="tacheId" defaultValue="">
                  <option value="">—</option>
                  {taches.map((t) => <option key={t.id} value={t.id}>{t.titre}</option>)}
                </Select>
              </Champ>
              <Champ id="nl-phase" libelle="Exigé pour sortir de la phase" optionnel aide="Le gate correspondant exigera ce livrable validé.">
                <Select id="nl-phase" name="requisPourPhase" defaultValue="">
                  <option value="">Aucune</option>
                  {ORDRE_PHASES.map((p) => <option key={p} value={p}>{LIBELLE_PHASE[p]}</option>)}
                </Select>
              </Champ>
            </div>
          </Formulaire>
        </Repli>
      )}
      <Card>
        <CardContent className="divide-y">
          {livrables.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune pièce à déposer.</p>
          ) : (
            livrables.map((l) => <CarteLivrable key={l.id} l={l} />)
          )}
        </CardContent>
      </Card>
    </div>
  );
}
