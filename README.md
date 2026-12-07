# GIX Gestion

Application web interne de gestion de projet, en français.
Hiérarchie : **Portefeuille > Programme > Projet > Lot > Tâche**.

Stack : Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, composants de type shadcn/ui, zod, Vitest.

Les 7 étapes de livraison sont terminées. L'authentification et les données sont **fictives** : elles sont isolées derrière deux interfaces, à remplacer par le SSO et la base de données internes (voir plus bas).

## Démarrer

```bash
npm install
npm run dev          # http://localhost:3000, puis choisir un compte fictif
npm test             # 91 tests : droits, périmètres, règles métier, gates, audit…
npm run typecheck && npm run lint
npm run build        # build de production
npm start            # ou SESSION_SECRET="…32 caractères minimum…" npm start
```

`SESSION_SECRET` (32 caractères minimum) signe le cookie de session. Il est **facultatif tant que l'authentification est fictive** (un secret de démonstration est alors utilisé, avec un avertissement dans les logs) et **devient obligatoire avec le SSO**. Les données sont en mémoire : elles sont réinitialisées à chaque redémarrage du serveur. Leurs dates sont calculées par rapport au jour de démarrage, pour que la démonstration reste réaliste.

## Comptes de démonstration (8 utilisateurs + 2 cas de connexion)

L'écran de connexion simule l'**annuaire de l'entreprise** : on choisit une personne, comme si elle venait de s'identifier avec son compte d'entreprise. Personne ne crée de compte à la main :
- **première connexion** : le compte GIX est créé automatiquement ;
- **connexions suivantes** : le compte est retrouvé, et le nom, le rôle et la cellule sont resynchronisés avec l'annuaire ;
- le **rôle et la cellule viennent des groupes de l'annuaire** (`GIX-DIRECTEURS`, `GIX-PORTEURS-DEV`, `GIX-MEMBRES-DATA`…, voir `src/config/annuaire.ts`). Sans groupe GIX, l'accès est refusé avec un message explicite.

| Rôle | Comptes | Écran d'accueil |
|---|---|---|
| Membre de cellule | Léa Garnier, Thomas Roux (Dév., aussi porteur d'*Outillage DevOps*), Inès Fontaine (Infra), Hugo Lambert (Data) | Vue Cellule `/cellule` (+ Vue Projet si porteur d'un projet) |
| Porteur de projet | Julien Moreau (Dév., aussi membre sur *Outillage DevOps*), Sophie Lefèvre (Infra), Karim Haddad (Data) | Vue Projet `/projets` (+ Vue Cellule si affecté ailleurs) |
| Directeur de programme (une seule personne) | Philippe Durand (vue globale sur toute l'entreprise) | Vue Macro `/macro` + Administration |
| Nouvelle arrivée (groupe `GIX-MEMBRES-DEV`) | Camille Dubois | Compte créé à sa première connexion → Vue Cellule |
| Salarié sans groupe GIX | Marc Petit | Accès refusé, aucun compte créé |

**Jeu de données** : 2 programmes et 5 projets, dans des phases et des situations contrastées.

| Projet | Phase | Situation de démonstration |
|---|---|---|
| PRJ-001 Portail collaborateurs | Exécution | Météo orange, jalon clé du pilote en retard, tâche bloquée (API RH), livrable rejeté |
| PRJ-002 Migration cloud privé | Planification | Budget pas encore entièrement ventilé ; **demande de report de date en attente** |
| PRJ-003 Outillage DevOps | Cadrage | Porté par Thomas (membre Dév.) avec Julien en appui ; fiche à compléter pour passer en Planification |
| PRJ-004 Référentiel client unique | Exécution | Météo rouge en retard, dérapage de coût, risque critique, changement de budget déjà approuvé |
| PRJ-005 Baromètre satisfaction | Initialisation | **Passage en Cadrage soumis**, en attente de la décision de Philippe Durand |

Le jeu comprend aussi un arbitrage rendu, 6 risques, 6 actions, des historiques de météo et l'historique des gates.

**Parcours suggéré** :
1. Léa met à jour une tâche, signale un blocage, saisit ses temps et dépose un livrable.
2. Julien résout le blocage et publie sa météo sur *Portail collaborateurs* ; dans la **Vue Cellule**, il agit aussi comme membre sur la tâche qui lui est assignée dans *Outillage DevOps*.
3. Thomas, membre Dév. désigné porteur d'*Outillage DevOps*, complète la fiche et la checklist jusqu'à pouvoir soumettre le passage de phase.
4. Philippe valide ce passage (ce qui fige la référence), tranche le report de date demandé par Sophie, peut changer le porteur d'un projet et consulte le journal d'audit complet.

## Fonctionnalités par rôle

- **Membre de cellule (Vue Cellule)** : ses tâches en liste ou en kanban, l'avancement et le statut, la feuille de temps hebdomadaire, le signalement de blocage, le dépôt de livrables avec versions. S'il est désigné porteur d'un projet par le directeur, il accède en plus à la **Vue Projet** pour ce projet uniquement.
- **Porteur (Vue Projet)** :
  - synthèse et planning (Gantt, lots, tâches, jalons) ;
  - équipe et allocation (affectation limitée aux membres actifs de la **cellule du projet**), budget prévu et consommé, registre des risques et actions ;
  - validation des livrables, météo hebdomadaire ;
  - onglet Gouvernance : fiche, checklist, gates, demandes de changement ;
  - création de projet depuis un modèle, **dans sa cellule uniquement**, sans possibilité de suppression ;
  - s'il est affecté à un autre projet comme équipier, il y intervient via la **Vue Cellule**.
- **Directeur de programme (Vue Macro + Administration)** : vue globale sur **tous** les programmes et projets de l'entreprise : tableau de bord consolidé (KPI délai, coût, risques, météos), roadmap, décisions (gates, changements), arbitrages (dont suspension et réactivation d'un projet), désignation et changement de porteur (parmi les membres de la cellule du projet). En complément, l'Administration : consultation des comptes (il **ne crée, ne modifie ni ne désactive** aucun compte : c'est l'annuaire qui fait foi), référentiels, modèles de projet, suppression logique de projet et journal d'audit global.

## Protocole projet (non contournable, appliqué côté serveur)

- Cycle de vie Initialisation → Cadrage → Planification → Exécution → Clôture, sans saut ni retour.
- Chaque transition est un **gate** : champs obligatoires, checklist, livrables validés et exigences structurelles. La validation revient au niveau supérieur, avec séparation des pouvoirs. Le blocage est expliqué : « Pour passer en Planification, il manque : … ».
- La référence (périmètre, budget, dates et jalons clés) est **figée à la sortie de Cadrage**. Ensuite, toute modification passe par une **demande de changement** approuvée.
- La **météo hebdomadaire est obligatoire**. Une relance est envoyée le jeudi. Après le vendredi 18 h, une alerte part au porteur et au directeur.
- **Journal d'audit immuable** : qui, quoi, quand, avant et après. Les événements sont chaînés par SHA-256 et l'intégrité est vérifiée à chaque consultation.
- Les projets sont créés **uniquement à partir d'un modèle standardisé**.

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
  app/           pages (App Router) et Server Actions, par vue
  components/    UI : layout, formulaires, vues Cellule / Projet / Macro
tests/           Vitest
docs/            documentation par étape
```

## Documentation

1. [Modèle de données et matrice des droits](docs/01-modele-donnees-et-droits.md)
2. [Architecture, authentification, accès aux données, RBAC](docs/02-architecture.md)
3. [Vue Cellule](docs/03-vue-cellule.md)
4. [Vue Projet](docs/04-vue-projet.md)
5. [Vue Macro](docs/05-vue-macro.md)
6. [Workflow, gates, changements, audit](docs/06-workflow-gates-audit.md)

## Hypothèses et limites connues

- **Hébergement serverless (Vercel)** : les données en mémoire vivent dans chaque instance du serveur. Après une période d'inactivité ou si plusieurs instances tournent, on peut retrouver les données initiales ou voir disparaître une saisie récente. C'est sans conséquence pour une démonstration ; la base interne lève cette limite.
- Les données sont en mémoire (voir ci-dessus). Les fichiers déposés ne sont pas conservés : seuls leurs métadonnées et leurs versions le sont.
- Les relances météo sont déclenchées à la navigation, au plus toutes les 10 minutes, en attendant l'ordonnanceur interne.
- L'édition fine des gates d'un modèle n'a pas d'écran : les modèles se consultent et s'activent dans l'administration, et sont définis dans les données de référence.
- Les données de démonstration n'ont pas d'historique d'audit antérieur au démarrage : le journal se remplit avec les actions effectuées.
- Le retour à une phase antérieure n'est pas prévu (cycle strictement linéaire).
