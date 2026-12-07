import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { LIBELLE_PHASE, ORDRE_PHASES } from "@/domain";
import { exigerPermission, ouAccesRefuse } from "@/server/access/session";
import { droitsSurProjet, projetAutorise } from "@/server/services/projet/acces";
import { obtenirLivrablesProjet } from "@/server/services/projet/livrables-projet";
import { actionCreerLivrable } from "../../actions";
import { Champ, Formulaire } from "@/components/formulaire";
import { CarteLivrable } from "@/components/projet/carte-livrable";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Repli } from "@/components/ui/repli";

export const metadata: Metadata = { title: "Livrables du projet" };

export default async function PageLivrablesProjet({ params }: { params: Promise<{ id: string }> }) {
  const session = await exigerPermission("livrable.lire");
  const { id } = await params;
  const projet = await ouAccesRefuse(() => projetAutorise(session, id, "livrable.lire"));
  const droits = droitsSurProjet(session, projet);
  const { livrables, types, taches, personnes } = await obtenirLivrablesProjet(session, id);

  return (
    <div className="flex flex-col gap-6">
      {droits["projet.modifier"] && (
        <Repli titre={<span className="flex items-center gap-2"><Plus className="size-4" aria-hidden /> Ajouter un livrable attendu</span>}>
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
            <p className="text-sm text-muted-foreground">Aucun livrable.</p>
          ) : (
            livrables.map((l) => <CarteLivrable key={l.id} l={l} />)
          )}
        </CardContent>
      </Card>
    </div>
  );
}
