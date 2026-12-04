# Étape 1 — Modèle de données et matrice des droits

> Source de vérité dans le code : `src/domain/` (`entities.ts`, `enums.ts`, `lifecycle.ts`, `permissions.ts`).
> Ce document en est la lecture « métier ». En cas d'écart, le code fait foi.

## 1. Hypothèses retenues

| # | Hypothèse | Pourquoi / remplaçable ? |
|---|---|---|
| H1 | **Données fictives en mémoire** (JSON chargé au démarrage, sans Prisma/SQLite). | Aucune dépendance native, zéro installation. Les interfaces repository (étape 2) isolent tout : la BDD interne s'y branchera. |
| H2 | **Un rôle applicatif par utilisateur.** Le périmètre fin vient des liens : porteur d'un projet, directeur d'un programme, affectation à un projet. | Le SSO pourra fournir le rôle via ses groupes. |
| H3 | ✅ *Validé avec modification.* Le **porteur de projet crée des projets** (depuis un modèle), **uniquement dans sa cellule**, et en devient le porteur. Il **ne peut pas supprimer** de projet. Le directeur peut aussi créer un projet dans ses programmes, avec un porteur de la cellule choisie. Le projet démarre en Initialisation. | Chaque projet appartient à une cellule (`Projet.celluleId`). |
| H4 | **Tous les gates** sont soumis par le porteur et validés par le directeur du programme (niveau supérieur). | Même règle pour les 5 transitions, archivage compris. |
| H5 | Les **demandes de changement** (périmètre, budget, date/jalon clé) sont soumises par le porteur et approuvées par le directeur, **dès que le gate de Cadrage est validé** (la « référence » est alors figée). Avant, les valeurs sont libres. | On ne contrôle pas une référence qui n'existe pas encore. |
| H6 | ✅ *Validé avec modification.* L'**admin voit tout** (toutes les permissions de lecture, périmètre global). Il gère utilisateurs, référentiels, modèles, portefeuilles et programmes, et il est le seul à pouvoir **supprimer un projet** (suppression logique, auditée). Il ne saisit pas le contenu opérationnel des projets (tâches, météo, gates). | Les actions dans les projets restent celles de leurs acteurs. |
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
- **AffectationProjet** : personne × projet, avec une fonction et un % d'allocation. C'est ce qui définit le périmètre d'un membre.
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
- **Arbitrage** : décision du directeur sur un ou plusieurs projets de son programme.
- **EvenementAudit** : immuable. Qui (acteur + rôle), quoi (action, entité), quand, avant / après, rattachement projet / programme (pour filtrer par périmètre), hash chaîné.
- **Notification** : relances météo, demandes à traiter, livrables à valider, etc.

**Référentiels (admin)** : Cellule, TypeLivrable, CategorieBudget, ModeleProjet.

## 4. Cycle de vie et gates

```
Initialisation ──gate──▶ Cadrage ──gate──▶ Planification ──gate──▶ Exécution ──gate──▶ Clôture ──gate──▶ Archivé
```

- Seule la transition vers la phase **immédiatement suivante** existe (`transitionAutorisee`).
- Un gate se soumet si et seulement si **tous** les critères du modèle sont remplis. Sinon, l'écran liste ce qui manque (« Pour passer en Planification, il manque : … »).
- Validation par le directeur du programme, refus motivé possible. Chaque décision est auditée.
- Exigences par défaut (modifiables par modèle) :

| Sortie de | Champs obligatoires | Livrables validés | Contrôles |
|---|---|---|---|
| Initialisation | objectifs, bénéficiaires | Fiche d'opportunité | — |
| Cadrage | périmètre, hors périmètre, hypothèses, dates, budget | Note de cadrage | risques identifiés → **référence figée** |
| Planification | — | Planning de référence | ≥ 1 lot, ≥ 1 jalon clé, budget ventilé, ressources affectées |
| Exécution | — | PV de recette | toutes les tâches terminées |
| Clôture | — | Bilan de projet | actions closes → archivage |

## 5. Matrice des droits

Périmètres :
- **Soi** : éléments dont on est assigné, auteur ou déposant.
- **Affectés** : projets où l'on est affecté.
- **Portés** : projets dont on est porteur.
- **Sa cellule** : projets de la cellule de l'utilisateur.
- **Programmes dirigés** : programmes que l'on dirige, et tous leurs projets.
- **Global** : tout.

« — » = refus.

| Permission | Membre de cellule | Porteur de projet | Directeur de programme | Admin |
|---|:-:|:-:|:-:|:-:|
| `portefeuille.lire` | — | — | Programmes dirigés | Global |
| `portefeuille.gerer` | — | — | — | Global |
| `programme.lire` | — | — | Programmes dirigés | Global |
| `programme.gerer` | — | — | — | Global |
| `projet.lire` | Affectés | Portés | Programmes dirigés | Global |
| `projet.creer` | — | Sa cellule | Programmes dirigés | — |
| `projet.modifier` | — | Portés | — | — |
| `projet.suspendre` | — | — | Programmes dirigés | — |
| `projet.supprimer` | — | — | — | Global |
| `tache.lire` | Affectés | Portés | Programmes dirigés | Global |
| `tache.creer` | — | Portés | — | — |
| `tache.affecter` | — | Portés | — | — |
| `tache.mettreAJour` | Soi | Portés | — | — |
| `temps.lire` | Soi | Portés | Programmes dirigés | Global |
| `temps.saisir` | Soi | Soi | — | — |
| `blocage.lire` | Affectés | Portés | Programmes dirigés | Global |
| `blocage.signaler` | Soi | Portés | — | — |
| `blocage.resoudre` | — | Portés | — | — |
| `livrable.lire` | Affectés | Portés | Programmes dirigés | Global |
| `livrable.deposer` | Soi | Portés | — | — |
| `livrable.valider` | — | Portés | — | — |
| `planning.lire` | Affectés | Portés | Programmes dirigés | Global |
| `planning.modifier` | — | Portés | — | — |
| `ressource.lire` | — | Portés | Programmes dirigés | Global |
| `ressource.affecter` | — | Portés | — | — |
| `budget.lire` | — | Portés | Programmes dirigés | Global |
| `budget.modifier` | — | Portés | — | — |
| `risque.lire` | — | Portés | Programmes dirigés | Global |
| `risque.gerer` | — | Portés | — | — |
| `meteo.lire` | Affectés | Portés | Programmes dirigés | Global |
| `meteo.publier` | — | Portés | — | — |
| `gate.soumettre` | — | Portés | — | — |
| `gate.valider` | — | — | Programmes dirigés | — |
| `changement.lire` | — | Portés | Programmes dirigés | Global |
| `changement.soumettre` | — | Portés | — | — |
| `changement.approuver` | — | — | Programmes dirigés | — |
| `tableauBord.lire` | — | — | Programmes dirigés | Global |
| `roadmap.lire` | — | — | Programmes dirigés | Global |
| `arbitrage.lire` | — | — | Programmes dirigés | Global |
| `arbitrage.decider` | — | — | Programmes dirigés | — |
| `audit.lire` | — | Portés | Programmes dirigés | Global |
| `notification.lire` | Soi | Soi | Soi | Soi |
| `utilisateur.lire` (consultation ; les comptes viennent de l'annuaire) | — | — | — | Global |
| `referentiel.gerer` | — | — | — | Global |
| `modele.gerer` | — | — | — | Global |

### Contrôle côté serveur

1. Chaque requête résout un `ContexteUtilisateur` à partir de l'`AuthProvider` : id, rôle, cellule, projets affectés, projets portés, programmes dirigés.
2. Chaque service appelle `autoriser(user, permission, ressource)` **avant** toute lecture ou écriture. En cas de refus, il renvoie un message clair, sans fuite d'information.
3. Les listes sont **filtrées à la source** : les repositories reçoivent le périmètre, l'interface n'a jamais à masquer quoi que ce soit.
4. Règles complémentaires (`REGLES_METIER`) :
   - séparation des pouvoirs ;
   - référence sous contrôle de changement ;
   - lecture seule si le projet est suspendu ou archivé ;
   - échéance météo.
5. L'interface utilise `aLaPermission(role, …)` uniquement pour afficher ou masquer menus et boutons. **Ce n'est jamais une sécurité.**

### Qui valide quoi

| Objet | Soumis par | Validé par |
|---|---|---|
| Livrable | Membre (tâche assignée) ou porteur | Porteur du projet (pas le déposant) |
| Blocage | Membre assigné ou porteur | Résolu par le porteur |
| Passage de phase (gate) | Porteur | Directeur du programme |
| Demande de changement | Porteur | Directeur du programme |
| Arbitrage / suspension | — | Directeur du programme |
| Création de projet (depuis un modèle) | — | Porteur (dans sa cellule) ou directeur (dans ses programmes) |
| Suppression de projet (logique) | — | Admin uniquement |
| Référentiels, modèles | — | Admin |
| Création, modification, désactivation de compte | — | Personne : création automatique à la première connexion, rôle et cellule repris de l'annuaire d'entreprise |
