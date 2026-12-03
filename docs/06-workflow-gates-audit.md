# Étape 6 — Workflow, gates, changements, audit

## Cycle de vie et gates

Initialisation → Cadrage → Planification → Exécution → Clôture → (archivage). Aucun saut, aucun retour.

Chaque sortie de phase est un **gate**, défini par le modèle du projet (`ModeleProjet.gates`) :
- champs obligatoires de la fiche ;
- checklist ;
- livrables requis, au statut validé ;
- exigences structurelles : lots, jalon clé, budget ventilé, risques, ressources, actions closes, tâches terminées.

| Élément | Où |
|---|---|
| Moteur d'évaluation (pur, testé) | `src/domain/gates.ts` : `evaluerGate`, `messageBloquant` |
| Services | `src/server/services/projet/gouvernance.ts` |
| Écran porteur | onglet **Gouvernance** `/projets/[id]/gouvernance` |
| Écran directeur | `/macro/decisions` |

L'en-tête de chaque projet affiche la prochaine étape réelle. Par exemple :
« Pour passer en Planification, il manque : le périmètre ; le livrable « Note de cadrage » validé ; au moins un risque identifié. »
Chaque manque renvoie à l'onglet où agir.

### Règles

- **Soumission** par le porteur, uniquement si tous les critères sont réunis. Un instantané des critères est stocké avec la demande, comme preuve.
- Une seule demande en attente par projet. Pendant l'examen, la fiche et la checklist sont verrouillées. La demande peut être annulée par son auteur.
- **Décision** par le directeur du programme. Séparation des pouvoirs : on ne décide pas de sa propre demande. Les critères sont **réévalués** au moment de la décision. Un refus exige un motif d'au moins 10 caractères.
- **Sortie de Cadrage** : la référence (périmètre, budget total, dates) est figée.
- **Sortie de Clôture** : le projet est archivé et passe en lecture seule.

## Demandes de changement

Une fois la référence figée, le périmètre, le budget total, les dates de début et de fin et les dates des jalons clés ne changent plus que par une demande de changement. La fiche les affiche verrouillés.

- Toute demande comprend : un titre, une justification et des impacts (délai, coût, risques). Elle conserve la valeur avant et la valeur après.
- Approbation par le directeur, avec séparation des pouvoirs. La demande est rejetée si la référence a bougé depuis sa soumission. Un nouveau budget ne peut pas être inférieur au budget déjà ventilé.
- À l'approbation, la référence (ou le jalon) est mise à jour. L'opération est auditée et le porteur est notifié.

## Météo obligatoire : relances et alertes

`src/server/services/relances.ts` :
- À partir du jeudi, une **relance** est envoyée au porteur si la météo de la semaine manque.
- Après le vendredi 18 h (ou si la semaine précédente manque), une **alerte** est envoyée au porteur **et** au directeur.
- Au plus une notification par projet, destinataire et semaine.
- Déclenchement opportuniste, limité à une exécution toutes les 10 minutes. `TODO: brancher ordonnanceur interne` : en production, à appeler par un job planifié.

## Journal d'audit

- Append-only : le repository n'a ni update ni delete. Chaque événement est chaîné par SHA-256 (`src/server/audit/integrite.ts`).
- `/audit` : consultation filtrée par périmètre (porteur : ses projets ; directeur : ses programmes ; admin : tout, y compris les événements hors projet).
- Filtres par projet et par action, pagination. Les valeurs avant et après sont affichées.
- L'intégrité de **toute** la chaîne est vérifiée à chaque affichage. Une altération est signalée avec le premier événement corrompu.
