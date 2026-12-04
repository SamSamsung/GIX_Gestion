# Étape 2 — Architecture, authentification, accès aux données, RBAC

## Couches

```
src/
├─ domain/            Modèle, cycle de vie, matrice des droits (pur TypeScript, sans dépendance)
├─ server/            Code exécuté UNIQUEMENT côté serveur (`import "server-only"`)
│  ├─ auth/           AuthProvider (interface) + implémentation fictive + cookie signé
│  ├─ data/           Repositories (interfaces) + implémentation en mémoire + données fictives
│  ├─ access/         Session, contexte utilisateur, périmètres → filtres, gardes
│  ├─ audit/          Chaînage cryptographique du journal (indépendant du stockage)
│  └─ services/       Cas d'usage : contrôle d'accès PUIS appel aux repositories
├─ config/navigation  Menus par rôle (dérivés de la matrice des droits)
├─ components/        UI (shadcn/ui dans components/ui, composants métier)
├─ app/               Pages Next.js (App Router) : appellent les services, jamais les repositories
└─ proxy.ts           Redirection optimiste vers /connexion sans cookie
```

Le flux d'une requête :
1. La page appelle `exigerPermission(...)`. Cette fonction lit la session via l'AuthProvider, calcule le contexte de l'utilisateur, puis vérifie que son rôle a le droit d'ouvrir l'écran.
2. La page appelle un service, par exemple `listerProjetsVisibles(session)`.
3. Le service vérifie le périmètre (`verifierAcces`) ou le traduit en filtre (`filtreProjets`), puis interroge le repository.
4. Le repository renvoie seulement les données autorisées. L'interface n'a rien à masquer.

## Points de remplacement

| Élément | Fichier unique à modifier | Contrat à respecter |
|---|---|---|
| SSO interne | `src/server/auth/index.ts` (`getAuthProvider`) | `AuthProvider` dans `src/server/auth/auth-provider.ts` |
| BDD interne | `src/server/data/index.ts` (`getRepositories`) | `Repositories` dans `src/server/data/repositories.ts` |

Tous les points concernés sont marqués `// TODO: brancher SSO interne` ou `// TODO: brancher BDD interne`.
Un `grep -rn "TODO: brancher" src` permet de les retrouver.

## Choix techniques

- **Provisionnement à la connexion** (`src/server/auth/provisionnement.ts`) : l'identité renvoyée par l'authentification de l'entreprise (identifiant d'annuaire, nom, adresse, groupes) suffit. Le compte GIX est créé à la première connexion, puis retrouvé et resynchronisé aux suivantes. Le rôle et la cellule sont déduits des groupes (`src/config/annuaire.ts`). Sans groupe GIX : accès refusé, aucun compte créé. Créations et changements sont audités.
- **Cookie de session signé (HMAC-SHA256)**, `httpOnly`, valable 10 h. Secret : `SESSION_SECRET` (au moins 32 caractères) ; à défaut, secret de démonstration, acceptable seulement avec l'authentification fictive. Obligatoire dès le branchement du SSO.
- **Repositories en mémoire** : ils renvoient des copies défensives. Le jeu de données est attaché à `globalThis` pour survivre au rechargement à chaud. Les données sont réinitialisées à chaque redémarrage du serveur.
- **Filtre déclaratif** (`Filtre<T>`) : égalité, liste de valeurs (`IN`), ou « contient » pour les champs tableau. Il se traduit directement en SQL.
- **Journal d'audit** : pas de méthode de modification ni de suppression dans l'interface. Chaque entrée contient l'empreinte SHA-256 de la précédente, et `verifierChaineAudit` détecte toute altération.
- **Messages de refus** : un élément hors périmètre et un élément inexistant donnent le même message, pour ne pas révéler l'existence d'un projet.
