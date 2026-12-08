import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { DonneesDocumentFE } from "@/lib/documents/types";
import { chargerImageConfig } from "./assets";
import type { ToilePdfMulti } from "./generer-pe-pdf";

function hexVersRgb(hex: string): string {
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return "0 0 0";
  return [m[1], m[2], m[3]].map((x) => (parseInt(x!, 16) / 255).toFixed(3)).join(" ");
}

function fmtNote(n: number | null): string {
  return n !== null ? n.toFixed(2) : "—";
}

/**
 * Dessine la Fiche d'Évaluation (FE) multi-pages dans une toile PDF :
 * bandeau officiel, moyenne générale, pyramide vectorielle 3 axes, matrice 4 catégories
 * (sans colonne ITEM) et observations des évaluateurs.
 */
export function dessinerFePdf(t: ToilePdfMulti, fe: DonneesDocumentFE, celluleId?: string): void {
  const cfg = obtenirConfigCellule(celluleId);
  const cFe = CONFIG_ORGANISATION.fe;
  const NAVY = hexVersRgb(cFe.couleurs.bandeau);
  const SEC = hexVersRgb(cFe.couleurs.section);
  const RADAR_STROKE = hexVersRgb(cFe.couleurs.radarContour);
  const NOIR = "0.06 0.09 0.14";
  const GRIS = "0.28 0.34 0.42";
  const BORD = "0.74 0.79 0.85";

  const M = 36;
  const CW = t.W - 2 * M;
  const TOP_Y = t.H - 36;
  const BOT_Y = 48;
  let y = TOP_Y;

  const nouvellePage = () => {
    t.nouvellePage();
    y = TOP_Y;
  };
  const assurerEspace = (h: number) => {
    if (y - h < BOT_Y) nouvellePage();
  };

  // --- EN-TÊTE ---
  const bannerH = 66;
  t.rect(M, y - bannerH, CW, bannerH, NAVY);
  const logoImg = chargerImageConfig(cfg.images.logoCellulePdf);
  if (logoImg && logoImg.ext === "jpg") {
    const imLogo = t.image("ImFeLogo", logoImg);
    t.cmd(`q 50 0 0 50 ${(M + 10).toFixed(1)} ${(y - bannerH + 8).toFixed(1)} cm ${imLogo} Do Q`);
  }

  const scoreW = 112;
  t.texteCentre(M + 64, CW - 64 - scoreW - 10, y - 24, cFe.titre, 14, "gras", "1 1 1");
  t.texteCentre(
    M + 64,
    CW - 64 - scoreW - 10,
    y - 45,
    fe.nomProjet || "NOM DU PROJET",
    10.5,
    "gras",
    "0.90 0.94 0.99",
  );

  // Boîte MOYENNE GÉNÉRALE
  const sx = M + CW - scoreW - 10;
  t.rect(sx, y - bannerH + 8, scoreW, bannerH - 16, "1 1 1", "0.18 0.25 0.35", 0.7);
  t.texteCentre(sx, scoreW, y - 22, "MOYENNE GÉNÉRALE", 7.5, "gras", NAVY);
  t.texteCentre(
    sx,
    scoreW,
    y - 44,
    fe.moyenneGenerale !== null ? `${fe.moyenneGenerale.toFixed(2)} / 5` : "— / 5",
    13.5,
    "gras",
    NOIR,
  );
  y -= bannerH + 14;

  // --- BLOC SYNTHÈSE + PYRAMIDE VECTORIELLE 3 AXES ---
  const blocH = 164;
  const pyrW = 240;
  const infoW = CW - pyrW - 10;

  t.rect(M, y - blocH, pyrW, blocH, "0.98 0.99 1", BORD, 0.7);
  t.texteCentre(M, pyrW, y - 16, "PYRAMIDE DES STATISTIQUES", 9, "gras", NAVY);

  // Coordonnées du radar triangulaire (PDF +y vers le haut)
  const cx = M + pyrW / 2;
  const cy = y - 100;
  const R = 48;
  const angles = [Math.PI / 2, -Math.PI / 6, (-5 * Math.PI) / 6];
  const pts = (vals: number[]) =>
    angles.map((a, i) => ({
      x: cx + R * (vals[i]! / 5) * Math.cos(a),
      y: cy + R * (vals[i]! / 5) * Math.sin(a),
    }));

  // Triangle de valeur rempli en bleu doux si au moins un axe est renseigné
  const vErgo = fe.pyramide.ergonomie ?? 0;
  const vPerf = fe.pyramide.performance ?? 0;
  const vRobu = fe.pyramide.robustesse ?? 0;
  const aValeur = fe.pyramide.ergonomie !== null || fe.pyramide.performance !== null || fe.pyramide.robustesse !== null;

  if (aValeur) {
    const pVal = pts([vErgo, vPerf, vRobu]);
    t.cmd(
      `q 0.80 0.88 0.99 rg ${pVal[0]!.x.toFixed(1)} ${pVal[0]!.y.toFixed(1)} m ${pVal[1]!.x.toFixed(1)} ${pVal[1]!.y.toFixed(1)} l ${pVal[2]!.x.toFixed(1)} ${pVal[2]!.y.toFixed(1)} l f Q`,
    );
  }

  // Grille concentrique (1..5) + rayons
  for (let lvl = 1; lvl <= 5; lvl++) {
    const gPts = pts([lvl, lvl, lvl]);
    t.cmd(
      `q 0.76 0.81 0.87 RG 0.45 w ${gPts[0]!.x.toFixed(1)} ${gPts[0]!.y.toFixed(1)} m ${gPts[1]!.x.toFixed(1)} ${gPts[1]!.y.toFixed(1)} l ${gPts[2]!.x.toFixed(1)} ${gPts[2]!.y.toFixed(1)} l h S Q`,
    );
  }
  const outer = pts([5, 5, 5]);
  for (const op of outer) {
    t.cmd(`q 0.76 0.81 0.87 RG 0.45 w ${cx.toFixed(1)} ${cy.toFixed(1)} m ${op.x.toFixed(1)} ${op.y.toFixed(1)} l S Q`);
  }

  // Contour net + points du polygone
  if (aValeur) {
    const pVal = pts([vErgo, vPerf, vRobu]);
    t.cmd(
      `q ${RADAR_STROKE} RG 1.4 w ${pVal[0]!.x.toFixed(1)} ${pVal[0]!.y.toFixed(1)} m ${pVal[1]!.x.toFixed(1)} ${pVal[1]!.y.toFixed(1)} l ${pVal[2]!.x.toFixed(1)} ${pVal[2]!.y.toFixed(1)} l h S Q`,
    );
    for (const pv of pVal) {
      t.rect(pv.x - 2, pv.y - 2, 4, 4, RADAR_STROKE);
    }
  }

  // Libellés des 3 sommets
  t.texteCentre(cx - 50, 100, cy + R + 12, `Ergo. (${fmtNote(fe.pyramide.ergonomie)})`, 8, "gras", NOIR);
  t.texte(cx + R * 0.72, cy - R * 0.65 - 4, `Perf. (${fmtNote(fe.pyramide.performance)})`, 8, "gras", NOIR);
  const robuLbl = `Robu. (${fmtNote(fe.pyramide.robustesse)})`;
  t.texte(
    Math.max(M + 6, cx - R * 0.72 - t.largeur(robuLbl, 8)),
    cy - R * 0.65 - 4,
    robuLbl,
    8,
    "gras",
    NOIR,
  );

  // Carte droite : moyennes par catégorie + participation
  const ix = M + pyrW + 10;
  t.rect(ix, y - blocH, infoW, blocH, "1 1 1", BORD, 0.7);
  t.texte(ix + 10, y - 16, "RÉSUMÉ PAR CATÉGORIE", 9, "gras", NAVY);
  let iy = y - 34;
  for (const cat of fe.categories) {
    const notesC = cat.criteres.filter((c) => c.moyenne !== null).length;
    t.rect(ix + 10, iy - 22, infoW - 20, 22, "0.96 0.97 0.99", "0.84 0.88 0.92", 0.5);
    t.texte(ix + 16, iy - 14.5, cat.titreFe, 8.5, "gras", NOIR);
    t.texte(ix + 112, iy - 14.5, `${notesC}/${cat.criteres.length} critère(s)`, 7.5, "normal", GRIS);
    const mv = cat.moyenne !== null ? `${cat.moyenne.toFixed(2)} / 5` : "—";
    const mvw = t.largeur(mv, 9);
    t.texte(ix + infoW - 18 - mvw, iy - 14.5, mv, 9, "gras", NAVY);
    iy -= 26;
  }
  const recoTxt =
    fe.tauxRecommandation !== null ? ` · ${fe.tauxRecommandation} % recommandent` : "";
  t.texte(
    ix + 10,
    y - blocH + 12,
    `${fe.nbRepondantsOperateurs} avis opérateur(s)${recoTxt}`,
    8,
    "normal",
    GRIS,
  );
  y -= blocH + 16;

  // --- MATRICE PAR CATÉGORIE (SANS COLONNE ITEM) ---
  // Si beaucoup d'opérateurs, afficher au maximum les 5 premiers dans le tableau + colonne Moyenne
  const maxEvCols = Math.min(fe.evaluateurs.length, 6);
  const evVisibles = fe.evaluateurs.slice(0, maxEvCols);
  const evW = maxEvCols > 0 ? Math.min(48, Math.floor(215 / maxEvCols)) : 0;
  const moyW = 54;
  const critW = CW - maxEvCols * evW - moyW;

  for (const cat of fe.categories) {
    assurerEspace(48);
    // Bandeau catégorie
    t.rect(M, y - 20, CW, 20, SEC, NOIR, 0.6);
    t.texte(M + 8, y - 13.5, cat.titreFe, 9.5, "gras", "1 1 1");
    const mCat = `Moyenne : ${cat.moyenne !== null ? `${cat.moyenne.toFixed(2)} / 5` : "—"}`;
    const mCatW = t.largeur(mCat, 9);
    t.texte(M + CW - 8 - mCatW, y - 13.5, mCat, 9, "gras", "1 1 1");
    y -= 20;

    if (cat.criteres.length === 0) {
      t.rect(M, y - 20, CW, 20, "0.98 0.99 1", BORD, 0.5);
      t.texte(M + 8, y - 13, "Aucun critère défini dans le Programme d'Évaluation.", 8.5, "italique", GRIS);
      y -= 28;
      continue;
    }

    // En-tête de colonnes
    const dessinerHdrCat = () => {
      assurerEspace(38);
      t.rect(M, y - 18, critW, 18, "0.93 0.95 0.97", BORD, 0.6);
      t.texte(M + 6, y - 12, "Critère", 8, "gras", NOIR);
      evVisibles.forEach((ev, ei) => {
        const px = M + critW + ei * evW;
        t.rect(px, y - 18, evW, 18, "0.93 0.95 0.97", BORD, 0.6);
        const lbl = ev.estCellule ? "CELLULE" : ev.trigramme || ev.onglet;
        t.texteCentre(px, evW, y - 12, lbl, 7.5, "gras", NOIR);
      });
      t.rect(M + critW + maxEvCols * evW, y - 18, moyW, 18, "0.93 0.95 0.97", BORD, 0.6);
      t.texteCentre(M + critW + maxEvCols * evW, moyW, y - 12, "MOY.", 8, "gras", NOIR);
      y -= 18;
    };
    dessinerHdrCat();

    const maxCritChars = Math.max(24, Math.floor((critW - 10) / 4.5));
    for (const c of cat.criteres) {
      const lignes = t.decouper(c.intitule, maxCritChars).slice(0, 4);
      const rH = Math.max(18, 6 + lignes.length * 10.5);
      if (y - rH < BOT_Y) {
        nouvellePage();
        dessinerHdrCat();
      }
      t.rect(M, y - rH, critW, rH, "1 1 1", BORD, 0.55);
      lignes.forEach((l, li) => t.texte(M + 6, y - 11.5 - li * 10.5, l, 8, "normal", NOIR));

      evVisibles.forEach((_, ei) => {
        const px = M + critW + ei * evW;
        const n = c.notesParEvaluateur[ei] ?? null;
        t.rect(px, y - rH, evW, rH, ei === 0 && n !== null ? "0.94 0.97 1" : "1 1 1", BORD, 0.55);
        t.texteCentre(px, evW, y - rH / 2 - 3, n !== null ? String(n) : "—", 8.5, n !== null ? "gras" : "normal", NOIR);
      });

      const mx = M + critW + maxEvCols * evW;
      t.rect(mx, y - rH, moyW, rH, "0.95 0.97 0.99", BORD, 0.55);
      t.texteCentre(mx, moyW, y - rH / 2 - 3, fmtNote(c.moyenne), 8.5, "gras", NAVY);
      y -= rH;
    }
    y -= 10;
  }

  // --- OBSERVATIONS ET REMARQUES ---
  const obsList: string[] = [];
  for (const cat of fe.categories) {
    for (const c of cat.criteres) {
      c.observationsParEvaluateur.forEach((obs, ei) => {
        if (!obs.trim()) return;
        const ev = fe.evaluateurs[ei];
        obsList.push(`[${cat.titreFe} · ${c.intitule}] ${ev ? ev.nom : `Testeur ${ei}`} : ${obs.trim()}`);
      });
    }
  }
  for (const ev of fe.evaluateurs) {
    for (const cat of fe.categories) {
      const rem = (ev.remarquesParCategorie?.[cat.categorie] ?? "").trim();
      if (rem) {
        obsList.push(`[Remarque ${cat.titreFe}] ${ev.nom} : ${rem}`);
      }
    }
  }

  if (obsList.length > 0) {
    assurerEspace(40);
    t.rect(M, y - 18, CW, 18, SEC);
    t.texte(M + 8, y - 12.5, "OBSERVATIONS ET REMARQUES DES ÉVALUATEURS", 9, "gras", "1 1 1");
    y -= 24;
    for (const line of obsList) {
      const wrapped = t.decouper(`• ${line}`, 98);
      for (const wl of wrapped) {
        assurerEspace(14);
        t.texte(M + 6, y, wl, 8, "normal", GRIS);
        y -= 11.5;
      }
      y -= 2;
    }
  }
}
