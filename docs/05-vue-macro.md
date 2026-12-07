# Étape 5 — Vue Macro (directeur de programme)

## Écrans

| Écran | Route | Action principale |
|---|---|---|
| Tableau de bord consolidé | `/macro` | Repérer les projets en difficulté et les ouvrir |
| Roadmap | `/macro/roadmap` | Lire le calendrier de référence et les jalons clés |
| Décisions | `/macro/decisions` | Valider les gates, approuver les changements et rendre les arbitrages |

Le directeur de programme dispose d'une vue globale sur tous les programmes et projets de l'entreprise, et accède en complément aux écrans d'administration (`/admin/utilisateurs`, `/admin/referentiels`, `/admin/modeles`) ainsi qu'au changement de porteur et à la suppression logique de projet.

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

- Un arbitrage est rendu par le directeur de programme, sur n'importe quel programme de l'entreprise. Il comprend : un sujet, les options étudiées, la décision et sa justification.
- **La suspension et la réactivation d'un projet se font uniquement par un arbitrage.** Un seul projet coché. Un projet archivé est exclu.
- Un projet suspendu passe en lecture seule pour tous ses acteurs, avec un message explicite.
- L'arbitrage et le changement de statut sont audités. Le porteur reçoit une notification.

## Hypothèses

- La roadmap utilise les dates de référence, à défaut celles de la fiche. Avant la Planification, un projet n'a pas de dates : il est affiché comme tel.
- La couleur d'une barre est la dernière météo publiée. Un projet suspendu est hachuré.
