# Feuille de contexte — GIX Gestion

> But : reprendre le travail rapidement (nouvelle session, nouvelle personne) sans relire tout l'historique.
> Dernière mise à jour : 9 décembre 2026 (commit `74abafa`).

## 1. Règles de travail

- **Branche unique** : on travaille, commite et pousse sur `claude/intelligent-knuth-vg13pt`. Pas d'autre branche.
- **Avant chaque push** : `npm test && npm run typecheck && npm run lint && npm run build` doivent passer.
- **`AGENTS.md`** (généré par `next dev`) reste commité.
- **Configuration centralisée** : tout ce qui est propre à l'organisation (libellés, images, couleurs, signataires, valeurs par défaut) va dans `src/config/organisation.ts`, jamais en dur dans les composants.
- **Fidélité aux modèles** : l'aperçu web, l'export ODT et l'export PDF de chaque document doivent rester cohérents entre eux et fidèles aux modèles `.odt` fournis.
- **Règle de remplissage** : un champ vide prend la valeur automatique (projet, CCTP, marché, résultats d'essais…). Un champ rempli la remplace.
- **Documents propres** : pas de surlignage, de texte coloré « de travail » ni de crochets « [À REMPLIR] » dans les documents produits. Une valeur manquante s'écrit en pointillés (`……………………`), dans la couleur du texte.
- Échanges avec l'utilisateur **en français**.

## 2. Stack et commandes

Next.js 16 (App Router, version récente : lire `node_modules/next/dist/docs/` avant d'utiliser une API inconnue), React 19, TypeScript strict, Tailwind 4, composants type shadcn/ui, Zod 4, Vitest.

```bash
npm run dev                         # http://localhost:3000
npm test                            # Vitest (146 tests au dernier commit)
npm run typecheck && npm run lint
npm run build && PORT=3100 npm start
```

Les données sont **en mémoire** (`src/server/data/memory/`) et réinitialisées à chaque démarrage. La connexion est fictive : on choisit une personne sur `/connexion`.

## 3. Architecture (où chercher)

| Dossier | Contenu |
|---|---|
| `src/domain/` | Types métier et règles pures. `parcours.ts` porte le dossier de parcours d'un projet (STB, CDC, CCTP, CCAP, marché, PE, FE, RE, FDP). |
| `src/config/organisation.ts` | Toute la configuration d'organisation, une section par document (`stb`, `cdc`, `cctp`, `ccap`, `fdp`, `pe`, `re`, `fe`). |
| `src/lib/documents/` | Résolution des documents (partagée client/serveur) : `templates.ts` (builders `construireDocument*` → `DocumentModele`), `types.ts`, un résolveur par document officiel (`ccap.ts`, `rapport-evaluation.ts`, `fiche-produit.ts`, `contractuel.ts`), `registre.ts` (registre chronologique). |
| `src/server/documents/` | Exports : `generer-odt.ts` / `generer-pdf.ts` (aiguillage), un fichier par document (`generer-ccap-odt.ts`, `generer-ccap-pdf.ts`, `generer-pe-*.ts`, `generer-re-odt.ts`, `generer-fdp-*.ts`, `generer-fe-*.ts`), `zip-odf.ts`, `assets.ts`, images dans `templates/`. |
| `src/server/services/parcours.ts` | Services métier du parcours (droits, transitions de statut, enregistrements). |
| `src/app/(app)/projets/parcours-actions.ts` | Server actions + schémas Zod de saisie. |
| `src/app/api/documents/apercu-export/route.ts` | Export PDF/ODT depuis l'aperçu (schéma Zod du `DocumentModele`, un sous-schéma par document officiel). |
| `src/components/parcours/` | Éditeurs (`editeur-*.tsx`), `formulaire-etapes.tsx`, `apercu-document.tsx`, `feuilles-officielles.tsx` (rendu web fidèle des documents), `blocs-edition.tsx` (champs réutilisables). |
| `tests/` | Vitest ; `aide-session.ts` fournit `reinitialiserDonnees()` et `sessionDe(repos, "usr_…")`. |
| `docs/` | Documentation fonctionnelle (modèle de données, architecture, vues, workflow). |

## 4. Chaîne documentaire

Ordre du parcours : **STB → CDC (facultatif) → CCTP ⇄ SA → CCAP → dépôt du marché → acte d'engagement signé** en branche administrative, et **PE → FE → RE → FDP** en branche essais.

| Document | Rédigé par | Éditeur | Exports |
|---|---|---|---|
| STB | Porteur | `formulaire-stb.tsx` | PDF, `.ods` |
| CDC | Cellule | `editeur-cdc.tsx` | PDF, `.odt` |
| CCTP | Cellule, relu par la SA | `editeur-cctp.tsx` | PDF, `.odt` |
| CCAP valant acte d'engagement | SA | `editeur-ccap.tsx` (dans `editeur-marche.tsx`) | PDF, `.odt` |
| PE (programme d'évaluation) | Cellule | `editeur-pe.tsx` | PDF, `.odt` |
| FE (fiche d'évaluation) | Cellule + opérateurs | `formulaire-test-fe.tsx` | PDF, `.ods` |
| RE (rapport d'évaluation) | Cellule | `editeur-re.tsx` | PDF, `.odt` |
| FDP (fiche descriptive produit) | Automatique (+ saisie) | `editeur-fiche-descriptive.tsx` | PDF, `.odt` |

**Schéma commun d'un document officiel** :
1. un résolveur dans `src/lib/documents/` produit des données prêtes à afficher, avec les valeurs automatiques ;
2. le builder de `templates.ts` les place dans `DocumentModele.<doc>Officiel` ;
3. `feuilles-officielles.tsx` les affiche ; `ApercuDocument` choisit la feuille et défile jusqu'à `[data-section~="id"]` selon l'étape active du formulaire ;
4. `generer-odt.ts` et `generer-pdf.ts` les exportent ; la route `apercu-export` les valide avec Zod.

**Formulaires** : `FormulaireEtapes` affiche une catégorie à la fois (flèches ← →). `onEtapeActive(id)` sert à synchroniser l'aperçu. Attention : la carte porte `xl:self-start xl:sticky`. Si elle est placée dans une colonne flex et non directement dans la grille, lui passer `className="xl:static xl:self-stretch"` (et `min-w-0` sur la colonne), sinon elle déborde sur l'aperçu.

## 5. Points clés par document récent

### RE ↔ FDP
- La décision du RE (`DECISIONS_EVALUATION`, partagée avec `fdp.statuts`) n'existe qu'une fois choisie (`redaction.decisionChoisie`). Finaliser sans décision est refusé.
- Statut FDP = saisie manuelle, sinon décision du RE, sinon « En évaluation ».
- Calculs : moyennes exactes, arrondies une seule fois (évite 1,55 au lieu de 1,56). Note finale calculée en dixièmes entiers. Tests dans `tests/calculs-re.test.ts`.
- Commentaires colorés par auteur (`re.couleursCommentaires`) + champ « résumé » par critère (prévu pour un futur résumé par IA).

### CCAP (`src/lib/documents/ccap.ts`)
- 24 articles du modèle `CCAP_VALANT_BOULANGIX.odt`, plus couverture, annexes et sommaire.
- **Configuration** (`CONFIG_ORGANISATION.ccap`) : en-tête, bandeau, administration et représentant (« la BOULANGIX »), RPA, service gestionnaire, tribunal, procédure par défaut, valeurs par défaut (TVA 20 %, paiement 30 j, garantie 12 mois, pénalités 0,5 %/j plafonnées à 10 %), listes à puces du modèle (14.2, 14.4, 15.2).
- **Saisie SA** (`ContenuCCAP`, stocké dans `parcours.ccap.redaction`), formulaire en 12 étapes :
  1. couverture : titre, procédure de passation, n° de marché, titulaire, devis, annexes ;
  2. facturation Chorus (art. 3) ;
  3. documents et définitions, NDA (art. 4–5) ;
  4. objet et montant (art. 6), montant affiché en toutes lettres ;
  5. jalons structurés `{délai, unité, intitulé}` avec « Ajouter un jalon » ; durée = dernier jalon (art. 7) ;
  6. échéancier (art. 8) ;
  7. livraison (art. 9) ;
  8. propriété intellectuelle (art. 14) ;
  9. garantie (art. 15) ;
  10. pénalités et tableau libre de 12 lignes (art. 16) ;
  11. nantissement (art. 21) ;
  12. engagement et signatures, choix avance/reconduction (art. 24).
- **Valeurs reprises automatiquement** (`valeursAutoCCAP`) :
  - titre du projet ;
  - titulaire, sigles et termes, fournitures, jalons, adresse de livraison, garantie et signataire, depuis le CCTP ;
  - référence et montant engagé, depuis le marché ;
  - montant TTC, calculé.
- **Utilitaires testés** : `nombreEnLettres` (orthographe traditionnelle), `montantEnLettres`, `lireMontantEuros`, `formaterEuros`, `dateEnLettres`, `echeanceJalon`, `dureeDepuisJalons`.
- **ODT** : la table des matières est une vraie table LibreOffice ; ses numéros de page s'affichent après « Mettre à jour l'index ».
- **PDF** : texte justifié avec les métriques exactes Helvetica (`largeurHelvetica`), sommaire paginé.
- Fautes du modèle corrigées : « confiée à », « 2 annexes », « l'article », « non substantielles », total de pages du pied de page.

## 6. Pièges techniques connus

- **Zod 4** : pour un objet à clés d'enum partiel, utiliser `z.partialRecord`.
- **PDF maison** (`ToilePdfMulti` dans `generer-pe-pdf.ts`) :
  - encodage WinAnsi : « − » à remplacer par « - », pas de ☐/☒ (dessiner les cases) ;
  - images JPEG uniquement (DCTDecode) : chaque logo a une version `.jpg` dans `src/server/documents/templates/` ;
  - `largeurApproxWinAnsi` est approximative : pour justifier ou aligner finement, utiliser `largeurHelvetica` (`generer-ccap-pdf.ts`).
- **ODT** : XML écrit à la main puis zippé par `construireZip`. Toute image doit figurer dans le manifeste.
- **Hydratation** : les identifiants `uid()` créés dans un `useState` initial ne doivent pas apparaître dans le DOM (seulement en `key`).
- **Tests navigateur** : Chromium + Playwright sont préinstallés (`require('playwright')`). Lancer `pkill -f next-server` puis `PORT=3100 npm start` avant. Connexion : `getByLabel('Claire Martin').check()` puis bouton « Se connecter ».

## 7. Données de démonstration utiles

| Compte | Rôle | Usage typique |
|---|---|---|
| `usr_admin_srv` — Claire Martin | Service administratif (SA) | CCAP, relecture CCTP, marché : `/projets/prj_cloud/marche` (CCTP validé, CCAP à rédiger) |
| `usr_suiv_data` — Karim Haddad | Suiveur Data | `prj_crm` (RE finalisé) |
| `usr_mbr_dev1` — Léa Garnier | Membre Dév. | `prj_portail`, `prj_outillage` (PE, RE, FDP) |
| `usr_porteur_op1` — Antoine Mercier | Porteur | Dépôt de STB, tests subjectifs |
| `usr_chef_dep` — Philippe Durand | Chef de département | Vue macro, administration |

Projets : `prj_portail` (PRJ-001, acte signé), `prj_cloud` (PRJ-002, CCTP validé), `prj_outillage` (PRJ-003, CCTP soumis), `prj_crm` (PRJ-004, RE finalisé), `prj_satisfaction` (PRJ-005, STB soumise).

## 8. Historique récent

| Commit | Contenu |
|---|---|
| `74abafa` | CCAP : jalons structurés, procédure modifiable, plus de repères colorés ni de crochets |
| `32ec005` | CCAP valant acte d'engagement fidèle au modèle, rédigé par la SA |
| `0b9881c` | Synchronisation décision RE ↔ statut FDP |
| `ea16926` | Statut FDP depuis le RE, abréviations encadrées, commentaires colorés, audit des calculs |
| `895c255` | Rapport d'évaluation complet (formulaire, exports, alimentation FDP) |
| `b652442` et précédents | Formulaires par étapes, aperçu synchronisé, PE/FE, CCTP officiel, FDP |

## 9. Pistes ouvertes

- **Couleur de « Boulangerie »** en haut de la couverture du CCAP : passée en noir (couleur d'origine `#158466`). À confirmer avec l'utilisateur.
- **Résumé des commentaires du RE par IA** : le champ « résumé » existe, la génération reste à faire.
- **Table des matières de l'ODT du CCAP** : numéros de page à mettre à jour dans LibreOffice. Une mise à jour automatique à l'ouverture pourrait être étudiée.
- **Remplacement des briques fictives** : l'authentification et les dépôts en mémoire sont à remplacer par le SSO et la base de données internes (voir `README.md`).
