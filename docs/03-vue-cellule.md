# Étape 3 — Vue Cellule (membre de cellule)

## Écrans

| Écran | Route | Action principale |
|---|---|---|
| Mes tâches (liste / kanban) | `/cellule`, `/cellule?vue=kanban` | Ouvrir une tâche ou la déplacer dans le kanban |
| Fiche tâche | `/cellule/taches/[id]` | Mettre à jour l'avancement et le statut |
| Signaler un blocage | `/cellule/taches/[id]/blocage` | Décrire le blocage |
| Temps passé | `/cellule/temps?semaine=AAAA-Www` | Enregistrer la semaine |
| Mes livrables | `/cellule/livrables` | Déposer (ou redéposer) un livrable |
| Dépôt d'un livrable | `/cellule/livrables/[id]/deposer` | Envoyer le fichier |
| Notifications (tous rôles) | `/notifications` | Ouvrir une notification |

## Règles appliquées côté serveur

Ces règles sont dans `src/domain/regles-operationnelles.ts` et `src/server/services/*`.

**Droits**
- Un membre voit les tâches des projets où il est affecté. Il ne modifie que les siennes : statut, avancement, temps, blocage, dépôt.
- Un projet suspendu ou archivé est en lecture seule, avec un message explicite.

**Tâches**
- Statuts : À faire → En cours → En revue → Terminée. On peut revenir en arrière, mais pas sauter d'étape (par exemple, pas de passage direct de « À faire » à « Terminée »).
- « Terminée » met l'avancement à 100 %.
- Un avancement supérieur à 0 sur une tâche « À faire » la passe « En cours ».
- On ne choisit jamais « Bloquée » à la main : la tâche y passe quand on signale un blocage. Elle en sort quand le porteur le résout (Vue Projet, étape 4).

**Blocage**
- La description doit faire au moins 15 caractères.
- Un seul blocage ouvert par tâche.
- Le porteur est notifié.

**Temps passé**
- Saisie par quart d'heure, au maximum 24 h par jour.
- Pas de saisie dans le futur. La semaine en cours et les 4 précédentes restent modifiables.
- L'enregistrement est tout ou rien : si une seule valeur est invalide, rien n'est enregistré.

**Livrables**
- Chaque dépôt crée une nouvelle version, aucune n'est écrasée.
- Le livrable passe « En attente de validation » et le porteur est notifié.
- Un livrable validé ne peut plus être modifié.
- Taille maximale : 10 Mo. Seules les métadonnées sont conservées : `TODO: brancher BDD interne / GED`.

**Audit** : chaque écriture produit un événement d'audit avec l'état avant et après.

## Hypothèses

- Un membre peut passer lui-même une tâche « Terminée ». « En revue » sert si un contrôle est attendu.
- Le temps se saisit uniquement sur ses propres tâches.
- Le fuseau horaire de référence est `Europe/Paris`, pour « aujourd'hui » et pour l'affichage des heures.
