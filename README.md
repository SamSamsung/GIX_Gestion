# GIX Gestion

Application web interne de gestion de projet, en français.
Hiérarchie : **Portefeuille > Programme > Projet > Lot > Tâche**.

Stack : Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, composants de type shadcn/ui, zod, Vitest.

L'application implémente les **6 rôles et vues métier**, la **frise chronologique parallèle** (STB opérateur → CDC facultatif → division entre branche Administrative/Marché et branche Essais), l'**aperçu documentaire temps réel + génération PDF / LibreOffice (`.odt`)**, l'espace complet du **Chef de département** (portefeuille, Kanban glisser-déposer, Timeline interactive, temps & budget avec estimation à 45 €/h, export/import JSON) et la séparation entre validation technique (suiveur) et validation administrative (service administratif). L'authentification et les données sont **fictives** : elles sont isolées derrière deux interfaces, à remplacer par le SSO et la base de données internes (voir plus bas).

## Démarrer

```bash
npm install
npm run dev          # http://localhost:3000, puis choisir un compte fictif
npm test             # Suite Vitest (droits, frise parallèle, PDF/ODT, workflow, vues, audit…)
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
| Porteur de projet (opérateur) | Antoine Mercier, Nadia Benali | Vue Porteur `/porteur`, dépôt STB `/porteur/nouveau` & tests subjectifs `/essais` |
| Membre de cellule | Léa Garnier, Thomas Roux (Dév., aussi suiveur d'*Outillage DevOps*), Inès Fontaine (Infra), Hugo Lambert (Data) | Tableau de bord `/projets` (*Mes projets (suiveur)* + *Les projets de la cellule*) & `/cellule` |
| Suiveur de projet | Julien Moreau (Dév.), Sophie Lefèvre (Infra), Karim Haddad (Data) | Projets `/projets`, `/projets/decisions`, `/projets/validations` & Vue Cellule |
| Chef de cellule | Marc Laurent (Dév.), Élodie Bernard (Infra) | Projets `/projets`, `/cellule/suiveurs` (assignation des suiveurs) & Vue Cellule |
| Service administratif | Claire Martin | Documents & dossiers de marché `/administratif` + consultation projets |
| Chef de département | Philippe Durand (vue globale sur toute l'entreprise) | Vue Chef de département `/macro` + Administration `/admin/*` |
| Nouvelle arrivée (groupe `GIX-MEMBRES-DEV`) | Camille Dubois | Compte créé à sa première connexion → Projets de la cellule |
| Salarié sans groupe GIX | Marc Petit | Accès refusé, aucun compte créé |

**Jeu de données** : 2 programmes et 5 projets, dans des phases et des situations contrastées.

| Projet | Phase | Branche Administrative / Essais (démo) |
|---|---|---|
| PRJ-001 Portail collaborateurs | Exécution | **Acte d'engagement signé** (CCAP signé déposé → **point de non-retour** à 380 k€) ; programme d'essai et campagne subjective ouverts |
| PRJ-002 Migration cloud privé | Planification | CDC marqué *non requis* ; CCTP v1 validé par la SA, en attente de rédaction CCAP ; report de date en attente |
| PRJ-003 Outillage DevOps | Cadrage | Thomas (membre Dév.) désigné **suiveur** ; CCTP v1 soumis pour relecture SA ; campagne subjective ouverte |
| PRJ-004 Référentiel client unique | Exécution | SA a demandé des modifications sur le CCTP ; **rapport d'essai finalisé** avec moyenne subjective agrégée |
| PRJ-005 Baromètre satisfaction | Initialisation | STB soumise par Nadia ; passage en Cadrage soumis ; branches Marché & Essais prêtes à démarrer |

## Fonctionnalités par rôle

- **Porteur de projet / opérateur (`/porteur`, `/porteur/nouveau`, `/essais`)** : dépose un besoin via le formulaire **STB** (`/porteur/nouveau`, avec aperçu temps réel et export PDF ou LibreOffice Calc `.ods` — crée le projet pour la cellule cible), suit ses projets en **lecture seule** (sans pouvoir d'action sur l'exécution), et participe aux campagnes de **tests subjectifs** ouvertes à tous les opérateurs.
- **Membre de cellule (`/projets`, `/cellule`, `/projets/[id]/parcours`, `/marche`, `/essais`)** :
  - `/projets` affiche en priorité **« Mes projets (suiveur) »** puis **« Les projets de la cellule »** en dessous ;
  - droits étendus d'exécution sur tous les projets de la cellule (création de projet/STB dans sa cellule, tâches, temps, blocages, livrables, planning, risques, météo, soumission gates/changements hors budget, consultation seule du budget) ; ne peut **ni modifier le budget** (réservé au suiveur du projet et au chef de cellule), **ni modifier les rôles ou affectations dans l'équipe** (consultation seule sur `/equipe`) ;
  - édition du **Cahier des Charges** (facultatif : *Non requis* / *En cours* / *Finalisé*), rédaction et resoumission du **CCTP** en boucle avec la SA, pilotage du **programme d'essai** (tests objectifs + ouverture/clôture des campagnes subjectives + **rapport d'essai consolidé**), et téléchargement permanent de la **Fiche descriptive** en PDF ou `.odt`.
- **Suiveur de projet (`/projets/decisions`, `/projets/validations`)** : mêmes droits que la cellule + **modification du budget**, gestion des **affectations/fonctions d'équipe**, validation des passages de phase, approbation des changements, validation/rejet des **livrables techniques** et consultation de l'audit sur ses projets suivis.
- **Chef de cellule (`/cellule/suiveurs`, `/projets/nouveau`)** : droits cellule + **modification du budget** dans sa cellule, gestion des **affectations d'équipe**, **assignation et changement du suiveur** sur les projets de sa cellule + journal d'audit de la cellule.
- **Service administratif (`/administratif`, `/projets/[id]/marche`)** :
  - relecture itérative des **CCTP** (demande de modifications avec motif renvoyé à la cellule ou validation) ;
  - rédaction du **CCAP** (avec aperçu PDF / LibreOffice), validation du **dépôt du marché** effectué sur le logiciel externe de marché, puis dépôt du **CCAP signé** notifiant la cellule et déclenchant le **point de non-retour sur le financement** ;
  - validation/rejet des livrables portant l'option *validation administrative* et téléchargement de la Fiche descriptive.
- **Chef de département (`/macro/*` + `/admin/*`)** : vue globale sur toute l'entreprise (KPI consolidés, portefeuille, Kanban glisser-déposer, Timeline Gantt interactive, temps & budget à 45 €/h, export/import JSON, arbitrages, administration référentiels/modèles/audit).

## Frise chronologique parallèle & génération documentaire

1. **Besoin initial (STB)** : l'opérateur remplit la **STB** sur `/porteur/nouveau` ; un aperçu A4 se met à jour en direct et génère un document téléchargeable en **PDF** ou **LibreOffice Calc (`.ods`)**. La cellule cible est notifiée.
2. **Cahier des Charges (CDC — facultatif)** : la cellule peut marquer le CDC *Non requis*, le rédiger avec aperçu temps réel et l'exporter en PDF / `.odt`.
3. **Division en deux branches parallèles** :
   - **Branche Administrative (Marché)** : rédaction **CCTP** (cellule) → notifications et boucle de relecture **SA ⇄ Cellule** jusqu'à validation → rédaction **CCAP** (SA) → validation du **dépôt du marché** → dépôt du **CCAP signé** (= acte d'engagement, notification cellule et **point de non-retour sur le financement** : suppression logique du projet bloquée et réduction du budget en dessous du montant engagé bloquée côté serveur).
   - **Branche Essais** : rédaction du **Programme d'essai** (tests **objectifs** réalisés par la cellule + questionnaire de **tests subjectifs**) → l'ouverture d'une campagne subjective notifie **tous les opérateurs actifs** (pas uniquement le porteur du projet) via `/essais/[projetId]` → **Rapport d'essai consolidé** calculant automatiquement le taux de conformité objectif et les **moyennes** par critère et globale des réponses subjectives.
4. **Fiche descriptive de projet** : générée automatiquement dès la création du projet, enrichie au fil des saisies et téléchargeable à tout moment en **PDF** ou **LibreOffice (`.odt`)** depuis l'en-tête du projet ou `/projets/[id]/parcours`.

> **Personnalisation des modèles et questions** : les 7 gabarits documentaires (`STB`, `CDC`, `CCTP`, `CCAP`, `PROGRAMME_ESSAI`, `RAPPORT_ESSAI`, `FICHE_DESCRIPTIVE`) sont centralisés dans [`src/lib/documents/templates.ts`](src/lib/documents/templates.ts), et les questions par défaut du test subjectif dans [`QUESTIONS_SUBJECTIVES_DEFAUT`](src/domain/parcours.ts) pour être remplacés dès réception des modèles officiels.

## Protocole projet & sécurité (appliqués côté serveur)

- Chaque transition de phase (`Initialisation → Cadrage → Planification → Exécution → Clôture`) est un **gate** vérifié côté serveur, avec référence figée à la sortie de Cadrage et demandes de changement approuvées par le suiveur.
- La **météo hebdomadaire est obligatoire** (relance le jeudi, alerte après le vendredi 18 h).
- **Journal d'audit immuable** : chaîné par SHA-256 avec vérification d'intégrité à chaque consultation.
- Chaque page et chaque endpoint (`/api/projets/[id]/documents/[type]`, Server Actions…) revérifient rôle **et** périmètre côté serveur.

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
| `src/server/data/repositories.ts` | Une interface par entité (incluant `DossierParcoursRepository` et `ReponseTestSubjectifRepository`), filtres simples traduisibles en SQL — **ne pas modifier** |
| `src/server/data/memory/*` | Implémentation en mémoire et données fictives — à remplacer, ces fichiers disparaissent |
| `src/server/data/index.ts` | `getRepositories()` : retourner l'implémentation BDD |
| `AuditRepository` | Table en INSERT seul (aucun droit UPDATE/DELETE). `src/server/audit/integrite.ts` (chaînage SHA-256) est réutilisable tel quel |
| `src/app/(app)/cellule/actions.ts`, `src/server/services/livrables.ts` | Stockage des fichiers déposés (GED / CCAP signé) ; seule la clé ou le nom de pièce est conservé en base |
| `src/server/services/relances.ts` | Relances météo : à appeler depuis l'ordonnanceur interne (job horaire) |

Aucun composant ni aucune page n'accède aux données directement. Tout passe par `src/server/services/*`, qui appellent les repositories.

## Architecture

```
src/
  domain/        règles pures : enums, entités, parcours parallèle, cycle de vie, matrice des droits, gates
  lib/           utilitaires (dates Europe/Paris, formulaires zod, frise, templates documentaires)
  server/
    auth/        AuthProvider (fictif) + session signée
    access/      session, contexte utilisateur, périmètres → filtres
    data/        interfaces Repositories + implémentation mémoire
    documents/   générateurs binaires autonomes PDF 1.4 (`generer-pdf.ts`) & LibreOffice `.odt` (`generer-odt.ts`)
    audit/       chaînage d'intégrité SHA-256
    services/    cas d'usage : contrôle d'accès → règles → écriture → audit → notification
  app/           pages (App Router), routes API (/api/projets/[id]/documents/[type]…) et Server Actions
  components/    UI : layout, formulaires, frise parallèle, aperçu documentaire, vues par rôle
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
- Les pièces jointes déposées (hors documents générés à la volée en PDF / `.odt`) ne conservent que leurs métadonnées en mode mémoire ; la GED interne prendra le relais sur stockage persistant.
- Les relances météo sont déclenchées à la navigation, au plus toutes les 10 minutes, en attendant l'ordonnanceur interne.
- L'édition fine des gates d'un modèle n'a pas d'écran : les modèles se consultent et s'activent dans l'administration, et sont définis dans les données de référence.
- Les données de démonstration n'ont pas d'historique d'audit antérieur au démarrage : le journal se remplit avec les actions effectuées.
- Le cycle de vie principal reste linéaire ; les évolutions fonctionnelles ou contractuelles s'appuient sur la **frise chronologique parallèle** (Administration ⇄ Essais) et les demandes de changement.
