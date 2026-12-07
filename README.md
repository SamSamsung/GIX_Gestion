# GIX Gestion

Application web interne de gestion de projet, en français.
Hiérarchie : **Portefeuille > Programme > Projet > Lot > Tâche**.

Stack : Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, composants de type shadcn/ui, zod, Vitest.

L'application implémente les **6 rôles et vues métier**, l'espace complet du **Chef de département** (portefeuille, Kanban glisser-déposer, Timeline interactive, temps & budget avec estimation à 45 €/h, export/import JSON) et la séparation entre validation technique (suiveur) et validation administrative (service administratif). L'authentification et les données sont **fictives** : elles sont isolées derrière deux interfaces, à remplacer par le SSO et la base de données internes (voir plus bas).

## Démarrer

```bash
npm install
npm run dev          # http://localhost:3000, puis choisir un compte fictif
npm test             # Suite Vitest (droits, périmètres, workflow, vues, chef de département, audit…)
npm run typecheck && npm run lint
npm run build        # build de production
npm start            # ou SESSION_SECRET="…32 caractères minimum…" npm start
```

`SESSION_SECRET` (32 caractères minimum) signe le cookie de session. Il est **facultatif tant que l'authentification est fictive** (un secret de démonstration est alors utilisé, avec un avertissement dans les logs) et **devient obligatoire avec le SSO**. Les données sont en mémoire : elles sont réinitialisées à chaque redémarrage du serveur. Leurs dates sont calculées par rapport au jour de démarrage, pour que la démonstration reste réaliste.

## Comptes de démonstration (13 utilisateurs + 2 cas de connexion)

L'écran de connexion simule l'**annuaire de l'entreprise** : on choisit une personne, comme si elle venait de s'identifier avec son compte d'entreprise. Personne ne crée de compte à la main :
- **première connexion** : le compte GIX est créé automatiquement ;
- **connexions suivantes** : le compte est retrouvé, et le nom, le rôle et la cellule sont resynchronisés avec l'annuaire ;
- le **rôle et la cellule viennent des groupes de l'annuaire** (`GIX-CHEFS-DEPARTEMENT`, `GIX-CHEFS-CELLULE-DEV`, `GIX-SUIVEURS-DEV`, `GIX-MEMBRES-DEV`, `GIX-SERVICE-ADMIN`, `GIX-PORTEURS`…, voir [`src/config/annuaire.ts`](src/config/annuaire.ts)). Sans groupe GIX, l'accès est refusé avec un message explicite.

| Rôle | Comptes | Écran d'accueil |
|---|---|---|
| Porteur de projet (opérateur) | Antoine Mercier, Nadia Benali | Vue Porteur `/porteur` (consultation seule) |
| Membre de cellule | Léa Garnier, Thomas Roux (Dév., aussi suiveur d'*Outillage DevOps*), Inès Fontaine (Infra), Hugo Lambert (Data) | Projets de la cellule `/projets` & `/cellule` (+ onglets *Suivi de projet* si désigné suiveur) |
| Suiveur de projet | Julien Moreau (Dév.), Sophie Lefèvre (Infra), Karim Haddad (Data) | Projets `/projets`, `/projets/decisions`, `/projets/validations` & Vue Cellule |
| Chef de cellule | Marc Laurent (Dév.), Élodie Bernard (Infra) | Projets `/projets`, `/cellule/suiveurs` (assignation des suiveurs) & Vue Cellule |
| Service administratif | Claire Martin | Documents à valider `/administratif` + consultation projets |
| Chef de département | Philippe Durand (vue globale sur toute l'entreprise) | Vue Chef de département `/macro` + Administration `/admin/*` |
| Nouvelle arrivée (groupe `GIX-MEMBRES-DEV`) | Camille Dubois | Compte créé à sa première connexion → Projets de la cellule |
| Salarié sans groupe GIX | Marc Petit | Accès refusé, aucun compte créé |

**Jeu de données** : 2 programmes et 5 projets, dans des phases et des situations contrastées.

| Projet | Phase | Situation de démonstration |
|---|---|---|
| PRJ-001 Portail collaborateurs | Exécution | Suivi par Julien, demandé par Antoine ; météo orange, jalon clé du pilote en retard, tâche bloquée (API RH), livrable rejeté, **devis en attente côté administratif** |
| PRJ-002 Migration cloud privé | Planification | Suivi par Sophie ; budget à compléter ; **demande de report de date en attente** pour le suiveur |
| PRJ-003 Outillage DevOps | Cadrage | Thomas (membre Dév.) désigné **suiveur** par le chef de cellule Marc, demandé par Antoine ; fiche à compléter pour passer en Planification |
| PRJ-004 Référentiel client unique | Exécution | Suivi par Karim, demandé par Nadia ; météo rouge en retard, dérapage de coût, risque critique, rapport de dédoublonnage à valider + **convention budgétaire à viser côté administratif** |
| PRJ-005 Baromètre satisfaction | Initialisation | Suivi par Karim, demandé par Nadia ; **passage en Cadrage soumis** par Hugo, en attente de la validation de Karim |

## Fonctionnalités par rôle

- **Porteur de projet / opérateur (`/porteur`)** : vision stricte en lecture seule sur les projets qu'il a demandés (avancement, phase, météo, dates, jalons clés, synthèse), sans aucun pouvoir de modification.
- **Membre de cellule (`/projets`, `/cellule`)** : accès étendu sur **tous les projets de sa cellule** pour avancer même sans le suiveur : création de projet dans sa cellule, mise à jour de tâches (`Mes tâches` ou `Toute la cellule` via le sélecteur), saisie de temps, blocages, dépôt de livrables, planning (lots, tâches avec ou sans lot, jalons), affectations, budget, risques, météo hebdomadaire et soumission de passage de phase / changement. Ne valide ni les étapes, ni les livrables.
- **Suiveur de projet (`/projets/decisions`, `/projets/validations`)** : mêmes droits que la cellule + validation des passages de phase (sur demande ou directe), approbation des demandes de changement, validation/rejet des **livrables techniques** et consultation de l'audit sur ses projets suivis. Un membre ou chef de cellule désigné suiveur d'un projet reçoit automatiquement ces droits sur ce projet.
- **Chef de cellule (`/cellule/suiveurs`)** : droits cellule + **assignation et changement du suiveur** sur les projets de sa cellule (parmi les personnes actives de cette cellule) + journal d'audit de la cellule.
- **Service administratif (`/administratif`)** : vue transverse sur tous les projets pour valider ou rejeter exclusivement les documents dont le type porte l'option **validation administrative** (devis, conventions, PV de recette…), plus consultation seule des fiches projets, budgets, plannings et météos.
- **Chef de département (`/macro/*` + `/admin/*`)** : vue globale sur toute l'entreprise :
  - `/macro` : tableau de bord consolidé (KPI tâches, heures, budget, risques, retards, alertes météo) ;
  - `/macro/portefeuille` : gestion des programmes (créer, renommer, couleur, lien URL, réordonner, supprimer), projets (création rapide avec ou sans programme, édition dates/budget/programme/couleur/lien, réordonner, suppression logique), lots (créer, renommer, lien URL, **réaffecter à un autre projet avec ses tâches**, supprimer en conservant les tâches) et tâches ;
  - `/macro/kanban` : tableau Kanban avec glisser-déposer inter-colonnes, ajout rapide (y compris jalons), filtres et masquage par projet/lot, et modale d'édition complète ;
  - `/macro/roadmap` : timeline / diagramme de Gantt interactif (programmes, projets, lots, tâches, jalons) avec glisser-déposer horizontal et redimensionnement de durée ;
  - `/macro/temps-budget` : suivi agrégé des heures passées, estimation budgétaire horaire (45 €/h), budget alloué par tâche, saisie rapide et suppression de temps ;
  - Export et import **JSON** compatibles avec l'outil de suivi existant (`/api/departement/export`) ;
  - `/macro/decisions` : arbitrages (dont suspension et réactivation d'un projet) ;
  - `/admin/*` : consultation des comptes (annuaire), gestion des référentiels (y compris le drapeau *validation administrative* sur les types de livrables), modèles de projet et journal d'audit global. (La validation des étapes reste au suiveur et celle des documents administratifs au service administratif.)

## Protocole projet (non contournable, appliqué côté serveur)

- Cycle de vie Initialisation → Cadrage → Planification → Exécution → Clôture, sans saut ni retour *(la refonte de la frise chronologique est prévue en étape 2)*.
- Chaque transition est un **gate** : champs obligatoires, checklist, livrables validés et exigences structurelles. La validation revient au suiveur du projet (avec séparation des pouvoirs sur demande soumise, ou validation directe). Le blocage est expliqué : « Pour passer en Planification, il manque : … ».
- La référence (périmètre, budget, dates et jalons clés) est **figée à la sortie de Cadrage**. Ensuite, toute modification passe par une **demande de changement** approuvée par le suiveur.
- Les types de livrables marqués **validation administrative** sont vérifiés exclusivement par le **service administratif**, même sur demande soumise dans un projet.
- La **météo hebdomadaire est obligatoire**. Une relance est envoyée le jeudi au suiveur. Après le vendredi 18 h, une alerte part au suiveur et au chef de département.
- **Journal d'audit immuable** : qui, quoi, quand, avant et après. Les événements sont chaînés par SHA-256 et l'intégrité est vérifiée à chaque consultation.

Chaque page revérifie la permission. Chaque service vérifie le rôle **et** le périmètre avant toute lecture ou écriture. Le menu n'est qu'un confort.

## Où brancher le SSO et la base de données internes

Tous les points de remplacement sont marqués dans le code :

```bash
grep -rn "TODO: brancher" src
```

### SSO interne

| Fichier | À faire |
|---|---|
| `src/server/auth/auth-provider.ts` | Contrat `AuthProvider` (`getCurrentUser`, `login`, `logout`, `getMethodeConnexion`) — **ne pas modifier** |
| `src/server/auth/auth-fictive.ts`, `annuaire-fictif.ts` | Implémentation fictive (choix d'une personne dans un annuaire simulé) — à remplacer par une classe OIDC / SAML qui appelle `provisionner(identité)` au retour du SSO |
| `src/server/auth/provisionnement.ts` | Création du compte à la première connexion, resynchronisation ensuite — **à réutiliser tel quel** |
| `src/config/annuaire.ts` | Correspondance groupes de l'annuaire → rôle et cellule : y mettre les vrais noms de groupes |
| `src/server/auth/index.ts` | `getAuthProvider()` : retourner la nouvelle implémentation |
| `src/server/auth/session-cookie.ts`, `src/proxy.ts` | Cookie de session et redirection : à aligner sur le SSO |
| `src/domain/entities.ts` (`Utilisateur.idExterne`), `src/server/data/repositories.ts` | Correspondance entre l'identité SSO et l'utilisateur interne |

Avec `getMethodeConnexion()` de type `redirection`, l'écran de connexion affiche automatiquement un bouton unique vers le fournisseur d'identité. Les rôles et les cellules viennent de l'annuaire, via `src/config/annuaire.ts`. Un salarié désactivé dans l'annuaire ne peut plus s'authentifier ; son compte GIX reste pour l'historique.

### Base de données interne

| Fichier | À faire |
|---|---|
| `src/server/data/repositories.ts` | Une interface par entité, filtres simples traduisibles en SQL — **ne pas modifier** |
| `src/server/data/memory/*` | Implémentation en mémoire et données fictives — à remplacer, ces fichiers disparaissent |
| `src/server/data/index.ts` | `getRepositories()` : retourner l'implémentation BDD |
| `AuditRepository` | Table en INSERT seul (aucun droit UPDATE/DELETE). `src/server/audit/integrite.ts` (chaînage SHA-256) est réutilisable tel quel |
| `src/app/(app)/cellule/actions.ts`, `src/server/services/livrables.ts` | Stockage des fichiers déposés (GED) ; seule la clé est conservée en base |
| `src/server/services/relances.ts` | Relances météo : à appeler depuis l'ordonnanceur interne (job horaire) |

Aucun composant ni aucune page n'accède aux données directement. Tout passe par `src/server/services/*`, qui appellent les repositories.

## Architecture

```
src/
  domain/        règles pures : enums, entités, cycle de vie, matrice des droits, gates, règles métier
  lib/           utilitaires (dates Europe/Paris, formulaires zod, frise…)
  server/
    auth/        AuthProvider (fictif) + session signée
    access/      session, contexte utilisateur, périmètres → filtres
    data/        interfaces Repositories + implémentation mémoire
    audit/       chaînage d'intégrité
    services/    cas d'usage : contrôle d'accès → règles → écriture → audit → notification
  app/           pages (App Router), routes API et Server Actions, par vue
  components/    UI : layout, formulaires, vues Cellule / Projet / Chef de département / Administratif / Porteur
tests/           Vitest
docs/            documentation technique initiale
```

## Documentation

1. [Modèle de données et matrice des droits](docs/01-modele-donnees-et-droits.md)
2. [Architecture, authentification, accès aux données, RBAC](docs/02-architecture.md)
3. [Vue Cellule](docs/03-vue-cellule.md)
4. [Vue Projet](docs/04-vue-projet.md)
5. [Vue Macro](docs/05-vue-macro.md)
6. [Workflow, gates, changements, audit](docs/06-workflow-gates-audit.md)

## Hypothèses et limites connues

- **Hébergement interne / démonstration en mémoire** : en mode mémoire, les données vivent dans chaque processus du serveur. En production interne, le remplacement de `src/server/data/memory/*` par la base de données interne assure la persistance.
- Les fichiers déposés ne sont pas conservés en mode mémoire : seuls leurs métadonnées et leurs versions le sont.
- Les relances météo sont déclenchées à la navigation, au plus toutes les 10 minutes, en attendant l'ordonnanceur interne.
- L'édition fine des gates d'un modèle n'a pas d'écran : les modèles se consultent et s'activent dans l'administration, et sont définis dans les données de référence.
- Les données de démonstration n'ont pas d'historique d'audit antérieur au démarrage : le journal se remplit avec les actions effectuées.
- Le retour à une phase antérieure n'est pas prévu (cycle strictement linéaire).
