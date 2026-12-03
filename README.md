# GIX Gestion

Application web interne de gestion de projet : Portefeuille > Programme > Projet > Lot > Tâche.
Stack : Next.js 16 (App Router), TypeScript, Tailwind CSS 4, shadcn/ui.

**Avancement** : étapes 1 (modèle de données et droits), 2 (authentification, données, RBAC, navigation), 3 (Vue Cellule), 4 (Vue Projet), 5 (Vue Macro) et 6 (workflow, gates, changements, audit) livrées.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:3000, puis choisir un compte fictif
npm test           # tests unitaires (droits, périmètres, repositories, audit, session)
npm run build      # build de production (SESSION_SECRET obligatoire pour `npm start`)
```

## Comptes de démonstration

| Rôle | Comptes |
|---|---|
| Membre de cellule | Léa Garnier, Thomas Roux (Dév.), Inès Fontaine (Infra), Hugo Lambert (Data) |
| Porteur de projet | Julien Moreau (Dév.), Sophie Lefèvre (Infra), Karim Haddad (Data) |
| Directeur de programme | Philippe Durand (Modernisation du SI), Nadia Benali (Expérience client) |
| Administrateur | Claire Martin |

## Où brancher le SSO et la BDD internes

- **SSO** : implémenter `AuthProvider` (`src/server/auth/auth-provider.ts`) et le retourner dans `src/server/auth/index.ts`.
- **BDD** : implémenter `Repositories` (`src/server/data/repositories.ts`) et le retourner dans `src/server/data/index.ts`.
- Tous les points sont marqués `TODO: brancher SSO interne` / `TODO: brancher BDD interne` (`grep -rn "TODO: brancher" src`).

## Documentation

- [Modèle de données et matrice des droits](docs/01-modele-donnees-et-droits.md)
- [Architecture, authentification, accès aux données, RBAC](docs/02-architecture.md)
- [Vue Cellule](docs/03-vue-cellule.md)
- [Vue Projet](docs/04-vue-projet.md)
- [Vue Macro](docs/05-vue-macro.md)
- [Workflow, gates, changements, audit](docs/06-workflow-gates-audit.md)
