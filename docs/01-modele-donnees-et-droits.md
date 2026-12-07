# Étape 1 — Modèle de données et matrice des droits

> Source de vérité dans le code : `src/domain/` (`entities.ts`, `enums.ts`, `lifecycle.ts`, `permissions.ts`).
> Ce document en est la lecture « métier ». En cas d'écart, le code fait foi.

## 1. Hypothèses retenues

| # | Hypothèse | Pourquoi / remplaçable ? |
|---|---|---|
| H1 | **Données fictives en mémoire** (JSON chargé au démarrage, sans Prisma/SQLite). | Aucune dépendance native, zéro installation. Les interfaces repository (étape 2) isolent tout : la BDD interne s'y branchera. |
| H2 | **Un rôle applicatif par utilisateur, avec cumul par projet.** Le périmètre fin vient des liens : porteur d'un projet, affectation à un projet. Un porteur affecté sur un autre projet y agit comme membre ; un membre de cellule désigné porteur d'un projet par le directeur y exerce les droits de porteur. | Le SSO pourra fournir le rôle de base via ses groupes. |
| H3 | ✅ *Validé avec modification.* Le **porteur de projet crée des projets** (depuis un modèle), **uniquement dans sa cellule**, et en devient le porteur. Il **ne peut pas supprimer** de projet. Le directeur peut aussi créer un projet sur n'importe quel programme, en désignant comme porteur tout membre actif (porteur ou membre) de la cellule choisie, et peut réaffecter le porteur d'un projet. Le projet démarre en Initialisation. | Chaque projet appartient à une cellule (`Projet.celluleId`). |
| H4 | **Tous les gates** sont soumis par le porteur du projet (`projet.porteurId`) et validés par le directeur de programme (niveau supérieur). | Même règle pour les 5 transitions, archivage compris. |
| H5 | Les **demandes de changement** (périmètre, budget, date/jalon clé) sont soumises par le porteur et approuvées par le directeur, **dès que le gate de Cadrage est validé** (la « référence » est alors figée). Avant, les valeurs sont libres. | On ne contrôle pas une référence qui n'existe pas encore. |
| H6 | ✅ *Validé avec modification (3 rôles).* Le **directeur de programme** est unique à l'échelle de l'entreprise : il voit **tous** les programmes et projets (`GLOBAL`), rend les décisions de gouvernance (gates, changements, arbitrages, désignation/changement de porteur) et administre l'outil (référentiels, modèles, consultation des comptes, suppression logique auditée d'un projet). Il ne saisit pas le contenu opérationnel des projets (tâches, planning, budget, risques, météo). | Fusion de la gouvernance macro et de l'administration de l'outil sur le 3ᵉ rôle. |
| H7 | **Séparation des pouvoirs** : personne ne valide ce qu'il a lui-même soumis ou déposé. | Exigence d'audit. |
| H8 | Météo due **chaque vendredi 18 h**. Relance le vendredi matin, alerte (porteur + directeur) si toujours absente le lundi 12 h. | Paramétrable (`REGLES_METIER.meteo`). |
| H9 | Pas de retour arrière de phase en v1. | Peut être ajouté plus tard, sous forme de demande de changement. |
| H10 | Fichiers des livrables : seules les métadonnées sont gérées, le stockage est simulé (`cleStockage`). | `// TODO: brancher BDD interne / GED`. |
| H11 | Montants en **centimes** (entiers), temps en **heures** (saisie par pas de 0,25 h), dates en ISO 8601. | Pas d'erreurs d'arrondi, données sérialisables. |
| H12 | Audit **append-only** et **chaîné par hash** (chaque événement contient le hash du précédent). | Toute altération devient détectable. |

## 2. Diagramme entité-relation

```mermaid
erDiagram
  PORTEFEUILLE ||--o{ PROGRAMME : contient
  PROGRAMME ||--o{ PROJET : contient
  PROJET ||--o{ LOT : "découpé en"
  LOT ||--o{ TACHE : contient
  UTILISATEUR ||--o{ PROGRAMME : "dirige"
  UTILISATEUR ||--o{ PROJET : "porte"
  UTILISATEUR }o--o{ TACHE : "assigné à"
  UTILISATEUR ||--o{ AFFECTATION_PROJET : ""
  PROJET ||--o{ AFFECTATION_PROJET : ""
  CELLULE ||--o{ UTILISATEUR : regroupe
  CELLULE ||--o{ PROJET : "possède"
  MODELE_PROJET ||--o{ PROJET : "instancie"
  TACHE ||--o{ SAISIE_TEMPS : ""
  TACHE ||--o{ BLOCAGE : ""
  PROJET ||--o{ LIVRABLE : ""
  LIVRABLE ||--o{ VERSION_LIVRABLE : "versions"
  TYPE_LIVRABLE ||--o{ LIVRABLE : type
  PROJET ||--o{ JALON : ""
  PROJET ||--o{ LIGNE_BUDGET : ""
  CATEGORIE_BUDGET ||--o{ LIGNE_BUDGET : ""
  PROJET ||--o{ RISQUE : ""
  RISQUE ||--o{ ACTION_PROJET : "traité par"
  PROJET ||--o{ METEO_PROJET : "hebdo"
  PROJET ||--o{ DEMANDE_PASSAGE_PHASE : gates
  PROJET ||--o{ DEMANDE_CHANGEMENT : ""
  PROGRAMME ||--o{ ARBITRAGE : ""
  UTILISATEUR ||--o{ EVENEMENT_AUDIT : "acteur"
  UTILISATEUR ||--o{ NOTIFICATION : "destinataire"
```

## 3. Entités

**Structure**
- **Portefeuille** : regroupement de programmes.
- **Programme** : rattaché à un portefeuille, avec un directeur (`directeurId`) et des dates.
- **Projet** : rattaché à un programme et à une **cellule**. Il a un porteur, un modèle d'origine, une `phase` (cycle de vie) et un `statut` (Actif / Suspendu / Archivé). On y trouve les champs de cadrage (objectifs, périmètre, hors périmètre, bénéficiaires, hypothèses, dates, budget), la **référence** figée au Cadrage, les réponses aux checklists et la dernière météo (copie pour la vue Macro). La suppression est **logique** (`supprimeLe`, `supprimeParId`) : rien n'est effacé physiquement.
- **Lot** : sous-ensemble d'un projet, avec un responsable optionnel et un ordre d'affichage.
- **Tâche** : rattachée à un lot. Le `projetId` est recopié pour contrôler le périmètre sans jointure. Elle a des assignés, un statut, un avancement de 0 à 100 %, une charge estimée, des dates et des dépendances (pour le Gantt).

**Opérationnel**
- **AffectationProjet** : personne × projet, avec une fonction et un % d'allocation. C'est ce qui définit le périmètre « membre » sur un projet (uniquement des membres actifs de la cellule du projet).
- **SaisieTemps** : heures passées par une personne, sur une tâche, à une date donnée.
- **Blocage** : signalé sur une tâche, il passe la tâche en `BLOQUEE`. Il est résolu par le porteur, avec une explication.
- **Livrable** : attendu → déposé → validé ou rejeté (avec motif). `requisPourPhase` indique le gate qui l'exige. Chaque dépôt crée une **VersionLivrable**, rien n'est écrasé.

**Administration projet**
- **Jalon** : date prévue et date réelle. `estCle` le place sous contrôle de changement.
- **LigneBudget** : prévu / consommé par catégorie (en centimes).
- **Risque** : probabilité × impact (1–4) = criticité (1–16), avec un propriétaire et un statut. **ActionProjet** : action liée à un risque, ou libre.
- **MetéoProjet** : une seule par projet et par semaine ISO. Elle donne une météo globale et une par axe (délai, coût, périmètre, risques), plus les faits marquants et les points d'attention.

**Gouvernance**
- **ModeleProjet** : lots et jalons par défaut. Pour chaque phase, les **exigences du gate** : champs obligatoires, checklist, types de livrables requis, contrôles structurels (au moins un lot, un jalon clé, budget ventilé, risques identifiés, toutes les tâches terminées).
- **DemandePassagePhase** : brouillon → soumise → approuvée / refusée. À la soumission, on garde un **instantané des critères** comme preuve.
- **DemandeChangement** : type, justification, impacts, valeur avant / après (typée selon le type), décision.
- **Arbitrage** : décision du directeur sur un ou plusieurs projets d'un programme.
- **EvenementAudit** : immuable. Qui (acteur + rôle), quoi (action, entité), quand, avant / après, rattachement projet / programme (pour filtrer par périmètre), hash chaîné.
- **Notification** : relances météo, demandes à traiter, livrables à valider, etc.

**Référentiels (directeur de programme)** : Cellule, TypeLivrable, CategorieBudget, ModeleProjet.

## 4. Cycle de vie et gates

```
Initialisation ──gate──▶ Cadrage ──gate──▶ Planification ──gate──▶ Exécution ──gate──▶ Clôture ──gate──▶ Archivé
```

- Seule la transition vers la phase **immédiatement suivante** existe (`transitionAutorisee`).
- Un gate se soumet si et seulement si **tous** les critères du modèle sont remplis. Sinon, l'écran liste ce qui manque (« Pour passer en Planification, il manque : … »).
- Validation par le directeur de programme, refus motivé possible. Chaque décision est auditée.
- Exigences par défaut (modifiables par modèle) :

| Sortie de | Champs obligatoires | Livrables validés | Contrôles |
|---|---|---|---|
| Initialisation | objectifs, bénéficiaires | Fiche d'opportunité | — |
| Cadrage | périmètre, hors périmètre, hypothèses, dates, budget | Note de cadrage | risques identifiés → **référence figée** |
| Planification | — | Planning de référence | ≥ 1 lot, ≥ 1 jalon clé, budget ventilé, ressources affectées |
| Exécution | — | PV de recette | toutes les tâches terminées |
| Clôture | — | Bilan de projet | actions closes → archivage |

## 5. Matrice des droits (3 rôles)

Périmètres :
- **Soi** : éléments dont on est assigné, auteur ou déposant.
- **Affectés** : projets où l'on est affecté.
- **Portés** : projets dont on est porteur (`projet.porteurId`).
- **Sa cellule** : projets de la cellule de l'utilisateur.
- **Global** : tous les portefeuilles, programmes et projets de l'entreprise.

Cumul par projet (`perimetresActifs`) :
- Un `PORTEUR_PROJET` cumule ses droits de porteur (sur ses projets portés) et ses droits de membre (sur les projets où il est affecté).
- Un `MEMBRE_CELLULE` désigné porteur d'un projet par le directeur exerce les droits de porteur uniquement sur ses projets portés (hors création de projet).

« — » = refus.

| Permission | Membre de cellule | Porteur de projet | Directeur de programme |
|---|:-:|:-:|:-:|
| `portefeuille.lire` | — | — | Global |
| `portefeuille.gerer` | — | — | Global |
| `programme.lire` | — | — | Global |
| `programme.gerer` | — | — | Global |
| `projet.lire` | Affectés | Portés (+ Affectés) | Global |
| `projet.creer` | — | Sa cellule | Global |
| `projet.modifier` | — *(Portés si désigné)* | Portés | — |
| `projet.changerPorteur` | — | — | Global |
| `projet.suspendre` | — | — | Global |
| `projet.supprimer` | — | — | Global |
| `tache.lire` | Affectés | Portés (+ Affectés) | Global |
| `tache.creer` | — *(Portés si désigné)* | Portés | — |
| `tache.affecter` | — *(Portés si désigné)* | Portés | — |
| `tache.mettreAJour` | Soi *(+ Portés si désigné)* | Portés (+ Soi) | — |
| `temps.lire` | Soi *(+ Portés si désigné)* | Portés (+ Soi) | Global |
| `temps.saisir` | Soi | Soi | — |
| `blocage.lire` | Affectés | Portés (+ Affectés) | Global |
| `blocage.signaler` | Soi *(+ Portés si désigné)* | Portés (+ Soi) | — |
| `blocage.resoudre` | — *(Portés si désigné)* | Portés | — |
| `livrable.lire` | Affectés | Portés (+ Affectés) | Global |
| `livrable.deposer` | Soi *(+ Portés si désigné)* | Portés (+ Soi) | — |
| `livrable.valider` | — *(Portés si désigné)* | Portés | — |
| `planning.lire` | Affectés | Portés (+ Affectés) | Global |
| `planning.modifier` | — *(Portés si désigné)* | Portés | — |
| `ressource.lire` | — *(Portés si désigné)* | Portés | Global |
| `ressource.affecter` | — *(Portés si désigné)* | Portés | — |
| `budget.lire` | — *(Portés si désigné)* | Portés | Global |
| `budget.modifier` | — *(Portés si désigné)* | Portés | — |
| `risque.lire` | — *(Portés si désigné)* | Portés | Global |
| `risque.gerer` | — *(Portés si désigné)* | Portés | — |
| `meteo.lire` | Affectés | Portés (+ Affectés) | Global |
| `meteo.publier` | — *(Portés si désigné)* | Portés | — |
| `gate.soumettre` | — *(Portés si désigné)* | Portés | — |
| `gate.valider` | — | — | Global |
| `changement.lire` | — *(Portés si désigné)* | Portés | Global |
| `changement.soumettre` | — *(Portés si désigné)* | Portés | — |
| `changement.approuver` | — | — | Global |
| `tableauBord.lire` | — | — | Global |
| `roadmap.lire` | — | — | Global |
| `arbitrage.lire` | — | — | Global |
| `arbitrage.decider` | — | — | Global |
| `audit.lire` | — *(Portés si désigné)* | Portés | Global |
| `notification.lire` | Soi | Soi | Soi |
| `utilisateur.lire` (consultation ; les comptes viennent de l'annuaire) | — | — | Global |
| `referentiel.gerer` | — | — | Global |
| `modele.gerer` | — | — | Global |

### Contrôle côté serveur

1. Chaque requête résout un `ContexteUtilisateur` à partir de l'`AuthProvider` : id, rôle, cellule, projets affectés, projets portés.
2. Chaque service appelle `autoriser(user, permission, ressource)` **avant** toute lecture ou écriture, en évaluant tous les `perimetresActifs` pour ce contexte. En cas de refus, il renvoie un message clair, sans fuite d'information.
3. Les listes sont **filtrées à la source** : les repositories reçoivent le périmètre, l'interface n'a jamais à masquer quoi que ce soit.
4. Règles complémentaires (`REGLES_METIER`) :
   - séparation des pouvoirs ;
   - référence sous contrôle de changement ;
   - lecture seule si le projet est suspendu ou archivé ;
   - affectation des ressources limitée aux membres actifs de la cellule du projet ;
   - échéance météo.
5. L'interface utilise `peutExercer(contexte, …)` uniquement pour afficher ou masquer menus et boutons. **Ce n'est jamais une sécurité.**

### Qui valide quoi

| Objet | Soumis par | Validé / décidé par |
|---|---|---|
| Livrable | Membre (tâche assignée) ou porteur | Porteur du projet (pas le déposant) |
| Blocage | Membre assigné ou porteur | Résolu par le porteur |
| Affectation à un projet | — | Porteur du projet (membres actifs de la cellule du projet uniquement) |
| Passage de phase (gate) | Porteur du projet | Directeur de programme |
| Demande de changement | Porteur du projet | Directeur de programme |
| Désignation / changement de porteur | — | Directeur de programme (membre actif de la cellule du projet) |
| Arbitrage / suspension | — | Directeur de programme |
| Création de projet (depuis un modèle) | — | Porteur (dans sa cellule) ou directeur (tout programme, tout membre de la cellule) |
| Suppression de projet (logique) | — | Directeur de programme uniquement |
| Référentiels, modèles | — | Directeur de programme |
| Création, modification, désactivation de compte | — | Personne : création automatique à la première connexion, rôle et cellule repris de l'annuaire d'entreprise |
