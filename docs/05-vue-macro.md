# Étape 5 — Vue Macro (directeur de programme)

## Écrans

| Écran | Route | Action principale |
|---|---|---|
| Tableau de bord consolidé | `/macro` | Repérer les projets en difficulté et les ouvrir |
| Roadmap | `/macro/roadmap` | Lire le calendrier de référence et les jalons clés |
| Décisions | `/macro/decisions` | Rendre un arbitrage (gates et changements : étape 6) |

L'administrateur ouvre les mêmes vues en lecture, sur tout le périmètre. Il ne rend pas d'arbitrage.

## Indicateurs (service `src/server/services/macro.ts`)

| KPI | Calcul |
|---|---|
| Délai tenu | Part des projets actifs sans jalon clé en retard, sans date de fin dépassée et avec au plus 2 tâches en retard |
| Coût maîtrisé | Part des projets actifs sans dérapage. Dérapage : consommé > 100 % de la référence, ou consommé > avancement + 10 points |
| Risques élevés | Risques ouverts de criticité ≥ 9 |
| Météos en retard | Projets actifs dont la météo de la semaine n'est pas publiée après le vendredi 18 h |
| Décisions en attente | Demandes de passage de phase et de changement soumises |

Par programme, le tableau de bord affiche :
- la répartition des météos (barre et légende chiffrée, lisible sans la couleur) ;
- le budget consommé par rapport à la référence ;
- une ligne par projet, avec ses alertes écrites en toutes lettres.

## Arbitrages

- Un arbitrage est rendu par le directeur, sur un de ses programmes. Il comprend : un sujet, les options étudiées, la décision et sa justification.
- **La suspension et la réactivation d'un projet se font uniquement par un arbitrage.** Un seul projet coché. Un projet archivé est exclu.
- Un projet suspendu passe en lecture seule pour tous ses acteurs, avec un message explicite.
- L'arbitrage et le changement de statut sont audités. Le porteur reçoit une notification.

## Hypothèses

- La roadmap utilise les dates de référence, à défaut celles de la fiche. Avant la Planification, un projet n'a pas de dates : il est affiché comme tel.
- La couleur d'une barre est la dernière météo publiée. Un projet suspendu est hachuré.
