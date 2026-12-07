# Étape 4 — Vue Projet (porteur de projet)

## Écrans

| Écran | Route | Action principale |
|---|---|---|
| Mes projets | `/projets` | Ouvrir un projet |
| Nouveau projet (assistant) | `/projets/nouveau` | Créer le projet depuis un modèle |
| Synthèse | `/projets/[id]` | Résoudre un blocage, suivre les indicateurs |
| Planning (Gantt + jalons) | `/projets/[id]/planning` | Ajouter / modifier une tâche |
| Équipe | `/projets/[id]/equipe` | Affecter une ressource |
| Budget prévu / consommé | `/projets/[id]/budget` | Ajouter une ligne |
| Risques et actions | `/projets/[id]/risques` | Ajouter un risque ou une action |
| Livrables | `/projets/[id]/livrables` | Valider / rejeter un livrable déposé |
| Météo hebdomadaire | `/projets/[id]/meteo` | Publier la météo de la semaine |
| À valider (tous projets) | `/projets/validations` | Valider / rejeter |

L'en-tête du projet affiche toujours : la phase (frise des 5 phases), la météo et son état
(à jour, à publier, en retard), et la **prochaine étape**. Les onglets et les boutons
n'apparaissent que si le rôle et le périmètre les autorisent (`droitsSurProjet`).

## Règles appliquées côté serveur

Services : `src/server/services/projet/*`. Règles pures : `src/domain/regles-projet.ts`.

**Création** (`creation.ts`)
- Uniquement à partir d'un modèle standardisé actif : lots, jalons et livrables attendus par gate sont générés.
- Porteur : cellule et porteur imposés (lui-même, sa cellule). Directeur : sur tous les programmes, avec tout membre actif de la cellule choisie comme porteur.
- Le projet démarre en Initialisation. Le nom est unique dans le programme. Personne ne supprime un projet, sauf le directeur de programme (suppression logique, auditée).

**Planning**
- Les personnes assignées doivent être affectées au projet (ou le porteur).
- Une tâche avec du temps saisi ou des livrables ne peut pas être supprimée.
- Une fois la référence figée (sortie de Cadrage), la date d'un jalon clé ne change plus que par une demande de changement (étape 6).

**Équipe**
- Seuls les membres actifs appartenant à la **cellule du projet** (hors porteur actuel) peuvent être affectés au projet. Pas de doublon.
- Le directeur de programme peut désigner ou changer le porteur du projet parmi les membres actifs de la cellule du projet (y compris un `MEMBRE_CELLULE`, qui obtient alors les droits de porteur sur ce projet).
- Au-delà de 100 % d'allocation, tous projets confondus, un avertissement de surallocation s'affiche.
- Retirer une personne qui a encore des tâches ouvertes est impossible.

**Budget**
- Montants en centimes. La somme du prévu ne dépasse pas le budget de référence.
- Une ligne déjà consommée ne peut pas être supprimée.

**Risques**
- Criticité = probabilité × impact (1 à 16). Élevée à partir de 9, moyenne à partir de 4.
- Un risque ne se clôt pas tant qu'une de ses actions est ouverte.

**Livrables**
- Séparation des pouvoirs : on ne valide pas un livrable qu'on a déposé soi-même.
- Un rejet exige un motif (10 caractères minimum), notifié au déposant.

**Météo**
- Une publication par semaine ISO, non modifiable. Échéance : vendredi 18 h (Europe/Paris).
- La météo globale ne peut pas être verte si un axe est rouge.
- Une météo orange ou rouge exige des points d'attention.
- Une météo rouge alerte le directeur de programme.

Toutes les écritures sont auditées : qui, quoi, quand, avant et après.

## Hypothèses

- Le Gantt est un rendu serveur en CSS, sans dépendance : lecture seule. Les modifications passent par les formulaires, pour l'accessibilité.
- Les formulaires conservent la saisie en cas d'erreur : soumission manuelle via `src/lib/soumission.ts`, car React 19 vide les formulaires par défaut.
