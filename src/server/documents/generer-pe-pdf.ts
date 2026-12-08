import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { DonneesDocumentPE } from "@/lib/documents/types";
import { chargerImageConfig, decoderImageDataUrl, type ImageChargee } from "./assets";

export type StylePdfMulti = "normal" | "gras" | "italique";

export interface ToilePdfMulti {
  W: number;
  H: number;
  pageCouranteIndex: () => number;
  nouvellePage: () => void;
  texte: (x: number, py: number, s: string, taille?: number, style?: StylePdfMulti, rgb?: string) => void;
  texteCentre: (x: number, w: number, py: number, s: string, taille?: number, style?: StylePdfMulti, rgb?: string) => void;
  texteSurPage: (
    pageIdx: number,
    x: number,
    py: number,
    s: string,
    taille?: number,
    style?: StylePdfMulti,
    rgb?: string,
  ) => void;
  rect: (x: number, py: number, w: number, h: number, fillRgb: string, strokeRgb?: string, strokeWidth?: number) => void;
  cmd: (c: string) => void;
  image: (nom: string, img: ImageChargee) => string;
  largeur: (s: string, taille: number) => number;
  decouper: (s: string, maxCars: number) => string[];
}

function hexVersRgb(hex: string): string {
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return "0 0 0";
  return [m[1], m[2], m[3]].map((x) => (parseInt(x!, 16) / 255).toFixed(3)).join(" ");
}

/** Dessine un portrait JPEG dans un masque circulaire Bézier afin d'éviter les coins blancs carrés. */
function dessinerImageCirculaire(t: ToilePdfMulti, imRef: string, cx: number, cy: number, r: number): void {
  const k = 0.55228475;
  const rc = r * 0.94;
  const f = (n: number) => n.toFixed(2);
  t.cmd("q");
  t.cmd(
    [
      `${f(cx)} ${f(cy + rc)} m`,
      `${f(cx + k * rc)} ${f(cy + rc)} ${f(cx + rc)} ${f(cy + k * rc)} ${f(cx + rc)} ${f(cy)} c`,
      `${f(cx + rc)} ${f(cy - k * rc)} ${f(cx + k * rc)} ${f(cy - rc)} ${f(cx)} ${f(cy - rc)} c`,
      `${f(cx - k * rc)} ${f(cy - rc)} ${f(cx - rc)} ${f(cy - k * rc)} ${f(cx - rc)} ${f(cy)} c`,
      `${f(cx - rc)} ${f(cy + k * rc)} ${f(cx - k * rc)} ${f(cy + rc)} ${f(cx)} ${f(cy + rc)} c`,
      "h W n",
      `${f(2 * r)} 0 0 ${f(2 * r)} ${f(cx - r)} ${f(cy - r)} cm ${imRef} Do`,
    ].join(" "),
  );
  t.cmd("Q");
}

/**
 * Programme d'Évaluation (PE) multi-pages fidèle à `PE_Modele_BOULANGIX.odt` :
 *  - Page 1 : Couverture Tableau8 (logos, bloc #5983b0, triangle + rectangle #355269, collage, logo rond central, 4 étiquettes)
 *  - Page 2 : ÉVOLUTION DU DOCUMENT (Tableau9 blanc minimaliste)
 *  - Page 3 : NOM DU PRODUIT (#5983b0 sans bandeau), photos produit côte à côte, Tableau7 blanc centré
 *  - Page 4 : Sommaire dynamique avec points de suite
 *  - Page 5+ : Sections 1 à 6 (Tableau10 sans bordure, Config + Programme #2a6099, définitions #666666)
 *  - Page suivante : Sections 7 à 10
 */
export function dessinerPePdf(t: ToilePdfMulti, pe: DonneesDocumentPE, celluleId?: string): void {
  const cfg = obtenirConfigCellule(celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const aides = cPe.aidesRedaction;
  const etiquette = cPe.couvertureEtiquettes;

  const BANDEAU = hexVersRgb(cPe.couleurs.bandeau); // #355269
  const ACCENT = hexVersRgb(cPe.couleurs.accent); // #5983b0
  const PROG_BLUE = hexVersRgb(cPe.couleurs.tableauProgramme); // #2a6099
  const NOIR = "0 0 0";
  const BLANC = "1 1 1";
  const GRIS_DEF = "0.40 0.40 0.40"; // #666666
  const GRIS_CAP = "0.38 0.42 0.48";
  const PLACEHOLDER = "0.698 0.698 0.698"; // #b2b2b2

  const M = 54;
  const CW = t.W - 2 * M; // 487pt (~17.18cm)
  const TOP_Y = t.H - 56; // 786pt
  const BOT_Y = 52;
  let y = TOP_Y;

  const nouvellePage = () => {
    t.nouvellePage();
    y = TOP_Y;
  };
  const assurerEspace = (h: number) => {
    if (y - h < BOT_Y) nouvellePage();
  };

  const texteDroite = (xDroite: number, py: number, s: string, taille: number, style: StylePdfMulti, rgb = NOIR) => {
    const w = t.largeur(s, taille);
    t.texte(xDroite - w, py, s, taille, style, rgb);
  };

  const ligneH = (x1: number, x2: number, py: number, rgb = NOIR, epaisseur = 0.5) => {
    t.cmd(`q ${rgb} RG ${epaisseur.toFixed(2)} w ${x1.toFixed(1)} ${py.toFixed(1)} m ${x2.toFixed(1)} ${py.toFixed(1)} l S Q`);
  };
  const ligneV = (px: number, y1: number, y2: number, rgb = NOIR, epaisseur = 0.5) => {
    t.cmd(`q ${rgb} RG ${epaisseur.toFixed(2)} w ${px.toFixed(1)} ${y1.toFixed(1)} m ${px.toFixed(1)} ${y2.toFixed(1)} l S Q`);
  };

  const logoCelluleImg = chargerImageConfig(cfg.images.logoCellulePdf);
  const logoEntiteImg = chargerImageConfig(cfg.images.logoEntitePdf);
  const couvImg = chargerImageConfig(cfg.images.peCouverturePdf);
  const imLogo1 =
    logoCelluleImg && logoCelluleImg.ext === "jpg" ? t.image("ImPeLogo", logoCelluleImg) : null;
  const imLogo2 =
    logoEntiteImg && logoEntiteImg.ext === "jpg" ? t.image("ImPeEnt", logoEntiteImg) : null;
  const imCouv = couvImg && couvImg.ext === "jpg" ? t.image("ImPeCouv", couvImg) : null;

  // ==================== PAGE 1 : COUVERTURE (Tableau8) ====================
  if (imLogo1) {
    t.cmd(`q 128 0 0 128 ${M.toFixed(1)} ${(TOP_Y - 128).toFixed(1)} cm ${imLogo1} Do Q`);
  }

  const xDroite = M + CW;
  texteDroite(xDroite, TOP_Y - 14, cfg.identite.entite, 12, "gras", NOIR);
  texteDroite(xDroite, TOP_Y - 42, cPe.titre, 21, "gras", NOIR);
  texteDroite(xDroite, TOP_Y - 68, `Auteur : ${pe.auteur || "—"}`, 11.5, "gras", NOIR);

  // Ligne 4 : petit logo entité + slogan à gauche | Document à droite
  if (imLogo2) {
    t.cmd(`q 26 0 0 26 ${(M + 8).toFixed(1)} ${(TOP_Y - 154).toFixed(1)} cm ${imLogo2} Do Q`);
  }
  t.texte(M + 42, TOP_Y - 145, cfg.identite.slogan, 10, "italique", NOIR);
  texteDroite(xDroite, TOP_Y - 145, cfg.identite.documentCellule, 11.5, "gras", NOIR);

  // Lignes 5-6 : N° et sigle
  texteDroite(xDroite, TOP_Y - 172, `N°   ${pe.numeroDocument || "AAAAMMJJ_RE_NOM"}`, 11.5, "gras", NOIR);
  texteDroite(xDroite, TOP_Y - 190, cfg.identite.sigleCellule, 11.5, "gras", NOIR);

  // Ligne 7 : titre complet de l'évaluation
  const evalTitreLignes = t.decouper(pe.titreEvaluation || pe.nomProjet, 66).slice(0, 2);
  let evalY = TOP_Y - 232;
  for (const l of evalTitreLignes) {
    t.texte(M, evalY, l, 13.5, "gras", NOIR);
    evalY -= 18;
  }

  // Ligne 8 (Tableau8.A8) : bloc #5983b0 + formes #355269 + collage + logo rond central + 4 étiquettes
  const boxY = 66;
  const boxH = 384;
  const boxTop = boxY + boxH; // 450
  t.rect(M, boxY, CW, boxH, ACCENT);

  // Forme 3 : rectangle #355269 en bas à gauche
  t.rect(M, boxY, 258, 138, BANDEAU);

  // Forme 2 : triangle rectangle #355269 en haut à droite (dépasse légèrement vers le haut)
  const triTop = boxTop + 32; // 482 — reste sous evalY (536)
  const triLeft = xDroite - 230;
  const triBot = boxTop - 134;
  t.cmd(
    `q ${BANDEAU} rg ${triLeft.toFixed(1)} ${triTop.toFixed(1)} m ${xDroite.toFixed(1)} ${triTop.toFixed(1)} l ${xDroite.toFixed(1)} ${triBot.toFixed(1)} l h f Q`,
  );

  // Collage central
  const colW = 342;
  const colH = 312;
  const colX = M + (CW - colW) / 2;
  const colY = boxY + (boxH - colH) / 2;
  if (imCouv) {
    t.cmd(`q ${colW.toFixed(1)} 0 0 ${colH.toFixed(1)} ${colX.toFixed(1)} ${colY.toFixed(1)} cm ${imCouv} Do Q`);
  }

  // Logo rond central détouré en Bézier circulaire au-dessus du collage
  if (imLogo1) {
    dessinerImageCirculaire(t, imLogo1, M + CW / 2, boxY + boxH / 2, 54);
  }

  // 4 étiquettes blanches en gras sur les quadrants (avec légère ombre pour la lisibilité)
  const coordsEtiq: [string, number, number][] = [
    [etiquette[0], colX + 16, colY + colH - 36],
    [etiquette[1], colX + colW - 88, colY + colH - 44],
    [etiquette[2], colX + 16, colY + 30],
    [etiquette[3], colX + colW - 96, colY + 30],
  ];
  for (const [label, lx, ly] of coordsEtiq) {
    t.texte(lx + 0.8, ly - 0.8, label, 10, "gras", "0 0 0");
    t.texte(lx, ly, label, 10, "gras", BLANC);
  }

  // ==================== PAGE 2 : ÉVOLUTION DU DOCUMENT (Tableau9 blanc) ====================
  nouvellePage();
  y -= 10;
  t.texteCentre(M, CW, y, "ÉVOLUTION DU DOCUMENT", 15.5, "gras", NOIR);
  y -= 42;

  const t9c1 = 74;
  const t9c2 = 78;
  const t9HdrH = 24;
  const t9RowH = 22;

  // En-tête Tableau9 : fond blanc, texte normal noir, bordures verticale interne + horizontale basse uniquement
  t.texteCentre(M, t9c1, y - 16, "Édition", 11, "normal", NOIR);
  t.texteCentre(M + t9c1, t9c2, y - 16, "Date", 11, "normal", NOIR);
  t.texte(M + t9c1 + t9c2 + 8, y - 16, "Nature de la modification", 11, "normal", NOIR);
  ligneH(M, M + CW, y - t9HdrH, NOIR, 0.55);
  ligneV(M + t9c1, y, y - t9HdrH, NOIR, 0.55);
  ligneV(M + t9c1 + t9c2, y, y - t9HdrH, NOIR, 0.55);
  y -= t9HdrH;

  const evolRows = [...pe.evolutions];
  while (evolRows.length < 6) evolRows.push({ edition: "", date: "", nature: "" });
  for (const e of evolRows) {
    const nat = t.decouper(e.nature, 58)[0] ?? "";
    if (e.edition) t.texteCentre(M, t9c1, y - 15, e.edition, 11, "normal", NOIR);
    if (e.date) t.texteCentre(M + t9c1, t9c2, y - 15, e.date, 11, "normal", NOIR);
    if (nat) t.texte(M + t9c1 + t9c2 + 8, y - 15, nat, 11, "normal", NOIR);
    ligneV(M + t9c1, y, y - t9RowH, NOIR, 0.55);
    ligneV(M + t9c1 + t9c2, y, y - t9RowH, NOIR, 0.55);
    y -= t9RowH;
  }

  // ==================== PAGE 3 : NOM DU PRODUIT + PHOTOS + TABLEAU 7 ====================
  nouvellePage();
  y -= 14;
  t.texteCentre(M, CW, y, pe.nomProduit || pe.nomProjet || "NOM DU PRODUIT", 21, "normal", ACCENT);
  y -= 38;

  const photosValides: { ref: string; w: number; h: number; legende: string }[] = [];
  pe.photos.forEach((ph, i) => {
    const img = decoderImageDataUrl(ph.dataUrl);
    if (!img || img.ext !== "jpg") return;
    const ref = t.image(`ImPeProd${i + 1}`, img);
    const maxW = pe.photos.length === 1 ? 260 : 230;
    const maxH = pe.photos.length === 1 ? 210 : 195;
    const ratio = img.width / Math.max(1, img.height);
    let pw = maxW;
    let phh = pw / ratio;
    if (phh > maxH) {
      phh = maxH;
      pw = phh * ratio;
    }
    photosValides.push({ ref, w: pw, h: phh, legende: ph.legende.trim() });
  });

  if (photosValides.length === 1) {
    const ph = photosValides[0]!;
    const px = M + (CW - ph.w) / 2;
    t.cmd(`q ${ph.w.toFixed(1)} 0 0 ${ph.h.toFixed(1)} ${px.toFixed(1)} ${(y - ph.h).toFixed(1)} cm ${ph.ref} Do Q`);
    y -= ph.h + 14;
    if (ph.legende) {
      t.texteCentre(M, CW, y, ph.legende, 9, "italique", GRIS_CAP);
      y -= 16;
    }
  } else if (photosValides.length >= 2) {
    for (let i = 0; i < photosValides.length; i += 2) {
      const a = photosValides[i]!;
      const b = photosValides[i + 1];
      const rowImgH = Math.max(a.h, b?.h ?? 0);
      assurerEspace(rowImgH + 34);
      const colW = (CW - 18) / 2;
      const drawOne = (ph: typeof a, cx: number) => {
        const px = cx + (colW - ph.w) / 2;
        const py = y - rowImgH + (rowImgH - ph.h) / 2;
        t.cmd(`q ${ph.w.toFixed(1)} 0 0 ${ph.h.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)} cm ${ph.ref} Do Q`);
        if (ph.legende) {
          t.texteCentre(cx, colW, y - rowImgH - 13, ph.legende, 8.5, "italique", GRIS_CAP);
        }
      };
      drawOne(a, M);
      if (b) drawOne(b, M + colW + 18);
      y -= rowImgH + (a.legende || b?.legende ? 28 : 16);
    }
  } else {
    y -= 28;
  }

  y -= 16;
  const metaRows: [string, string, string][] = [
    ["Fabricant", pe.fabricant, "Nom du fabricant"],
    ["Références", pe.referencesProduit, "Référence fabricant"],
    ["Version testée", pe.versionTestee, "Version précise du produit"],
    ["Date des essais", pe.dateEssais, "jj / mm / aaaa"],
    ["Testeurs", pe.testeurs, "Noms des personnels ayant réalisé les tests"],
    ["Numéro de rapport", pe.numeroDocument, "AAAAMMJJ_RE_NOM"],
  ];
  const mLw = 140;
  const mRw = CW - mLw;
  const mRowH = 26;
  assurerEspace(metaRows.length * mRowH + 12);
  for (const [lbl, val, ph] of metaRows) {
    const rempli = val.trim().length > 0;
    t.rect(M, y - mRowH, mLw, mRowH, BLANC, NOIR, 0.55);
    t.rect(M + mLw, y - mRowH, mRw, mRowH, BLANC, NOIR, 0.55);
    t.texte(M + 8, y - 16.5, lbl, 10, "gras", NOIR);
    t.texteCentre(
      M + mLw,
      mRw,
      y - 16.5,
      t.decouper(rempli ? val : ph, 54)[0] ?? ph,
      10,
      rempli ? "normal" : "italique",
      rempli ? NOIR : PLACEHOLDER,
    );
    y -= mRowH;
  }

  // ==================== PAGE 4 : SOMMAIRE (réservé puis rempli dynamiquement) ====================
  nouvellePage();
  const sommairePageIdx = t.pageCouranteIndex();
  const entreesSommaire: { titre: string; page: number }[] = [];

  // ==================== PAGES 5+ : SECTIONS 1 À 10 ====================
  nouvellePage();

  const titreSection = (titre: string) => {
    assurerEspace(38);
    entreesSommaire.push({ titre, page: t.pageCouranteIndex() + 1 });
    t.texte(M, y - 4, titre, 14, "gras", BANDEAU);
    y -= 24;
  };

  const texteParagraphes = (contenu: string, vide: string, maxCars = 88) => {
    const brut = (contenu || "").trim() || vide;
    for (const l of t.decouper(brut, maxCars)) {
      assurerEspace(15);
      t.texte(M, y, l, 10, "normal", NOIR);
      y -= 14;
    }
    y -= 8;
  };

  // 1 - Destinataires
  titreSection("1 - Destinataires");
  assurerEspace(16);
  t.texte(M, y, "Diffusion externe :", 10, "normal", NOIR);
  y -= 15;
  for (const d of pe.destinatairesExternes.length > 0 ? pe.destinatairesExternes : ["A REMPLIR"]) {
    for (const l of t.decouper(`•  ${d}`, 82)) {
      assurerEspace(14);
      t.texte(M + 18, y, l, 10, "normal", NOIR);
      y -= 14;
    }
  }
  y -= 4;
  assurerEspace(16);
  t.texte(M, y, "Diffusion interne :", 10, "normal", NOIR);
  y -= 15;
  for (const d of pe.destinatairesInternes.length > 0
    ? pe.destinatairesInternes
    : [`A REMPLIR (FORMAT : ${cfg.identite.formatDiffusionInterne})`]) {
    for (const l of t.decouper(`•  ${d}`, 82)) {
      assurerEspace(14);
      t.texte(M + 18, y, l, 10, "normal", NOIR);
      y -= 14;
    }
  }
  y -= 10;

  // 2 - Références
  titreSection("2 - Références");
  if (pe.referencesDoc.length > 0) {
    pe.referencesDoc.forEach((r, i) => {
      for (const l of t.decouper(`[${i + 1}] ${r}`, 84)) {
        assurerEspace(14);
        t.texte(M + 10, y, l, 10, "normal", NOIR);
        y -= 14;
      }
    });
  } else {
    t.texte(M + 10, y, "—", 10, "normal", NOIR);
    y -= 14;
  }
  y -= 10;

  // 3 - Abréviations (Tableau10 : 2 colonnes sans bordure ni en-tête, centré)
  titreSection("3 - Abréviations");
  const abrevRows = [...pe.abreviations];
  while (abrevRows.length < 3) abrevRows.push({ sigle: "", signification: "" });
  const halfW = CW / 2;
  for (const a of abrevRows) {
    assurerEspace(18);
    if (a.sigle) t.texteCentre(M, halfW, y, a.sigle, 10, "normal", NOIR);
    if (a.signification) t.texteCentre(M + halfW, halfW, y, t.decouper(a.signification, 40)[0] ?? a.signification, 10, "normal", NOIR);
    y -= 17;
  }
  y -= 10;

  // 4 - Contexte général
  titreSection("4 - Contexte général");
  texteParagraphes(pe.contexteGeneral, aides.contexteGeneral);

  // 5 - Description du matériel
  titreSection("5 - Description du matériel");
  texteParagraphes(pe.descriptionMateriel, aides.descriptionMateriel);

  // 6 - Programme détaillé des essais
  titreSection("6 - Programme détaillé des essais");
  texteParagraphes(pe.objectifGeneral, aides.programmeEssais);

  // Tableau Config (Object 2) centré ~364pt
  const cfgCols = [94, 118, 152] as const;
  const cfgW = cfgCols[0] + cfgCols[1] + cfgCols[2];
  const cfgX = M + (CW - cfgW) / 2;
  const cfgX0 = cfgX;
  const cfgX1 = cfgX + cfgCols[0];
  const cfgX2 = cfgX1 + cfgCols[1];
  const cfgRows = [...pe.configurations];
  while (cfgRows.length < 3) cfgRows.push({ numero: "", produit: "", nom: "" });

  assurerEspace(22 + cfgRows.length * 19 + 14);
  const cfgHdrs: [string, number, number][] = [
    ["N° de configuration", cfgX0, cfgCols[0]],
    ["Produit", cfgX1, cfgCols[1]],
    ["Nom", cfgX2, cfgCols[2]],
  ];
  for (const [h, cx, cw] of cfgHdrs) {
    t.rect(cx, y - 22, cw, 22, PROG_BLUE, NOIR, 0.7);
    t.texteCentre(cx, cw, y - 14.5, h, 8.5, "gras", BLANC);
  }
  y -= 22;

  for (const cf of cfgRows) {
    const numL = cf.numero ? t.decouper(cf.numero, 16) : [];
    const prodL = cf.produit ? t.decouper(cf.produit, 22) : [];
    const nomL = cf.nom ? t.decouper(cf.nom, 28) : [];
    const nL = Math.max(1, numL.length, prodL.length, nomL.length);
    const rowH = Math.max(19, 8 + nL * 10.5);
    assurerEspace(rowH + 4);
    t.rect(cfgX0, y - rowH, cfgCols[0], rowH, BLANC, NOIR, 0.7);
    t.rect(cfgX1, y - rowH, cfgCols[1], rowH, BLANC, NOIR, 0.7);
    t.rect(cfgX2, y - rowH, cfgCols[2], rowH, BLANC, NOIR, 0.7);
    numL.forEach((l, li) => t.texteCentre(cfgX0, cfgCols[0], y - 12.5 - li * 10.5, l, 8.5, "normal", NOIR));
    prodL.forEach((l, li) => t.texteCentre(cfgX1, cfgCols[1], y - 12.5 - li * 10.5, l, 8.5, "normal", NOIR));
    nomL.forEach((l, li) => t.texteCentre(cfgX2, cfgCols[2], y - 12.5 - li * 10.5, l, 8.5, "normal", NOIR));
    y -= rowH;
  }
  y -= 16;

  // Programme détaillé (Object 1) pleine largeur
  const pW = [60, 196, 65, 82, 84] as const; // somme = 487 = CW
  const pX = [M, M + pW[0], M + pW[0] + pW[1], M + pW[0] + pW[1] + pW[2], M + pW[0] + pW[1] + pW[2] + pW[3]] as const;
  const hdrH = 28;

  const drawProgHeader = () => {
    // Col 1 (Item) : FOND BLANC, TEXTE NOIR !
    t.rect(pX[0], y - hdrH, pW[0], hdrH, BLANC, NOIR, 0.7);
    t.texteCentre(pX[0], pW[0], y - 17, "Item", 9, "gras", NOIR);
    // Cols 2-5 : FOND #2a6099, TEXTE BLANC !
    t.rect(pX[1], y - hdrH, pW[1], hdrH, PROG_BLUE, NOIR, 0.7);
    t.texteCentre(pX[1], pW[1], y - 12, "Essais", 8.5, "gras", BLANC);
    t.texteCentre(pX[1], pW[1], y - 22.5, "(méthodologie/description)", 8, "gras", BLANC);

    t.rect(pX[2], y - hdrH, pW[2], hdrH, PROG_BLUE, NOIR, 0.7);
    t.texteCentre(pX[2], pW[2], y - 17, "Configuration", 8, "gras", BLANC);

    t.rect(pX[3], y - hdrH, pW[3], hdrH, PROG_BLUE, NOIR, 0.7);
    t.texteCentre(pX[3], pW[3], y - 12, "Mesures/", 8.5, "gras", BLANC);
    t.texteCentre(pX[3], pW[3], y - 22.5, "relevés", 8.5, "gras", BLANC);

    t.rect(pX[4], y - hdrH, pW[4], hdrH, PROG_BLUE, NOIR, 0.7);
    t.texteCentre(pX[4], pW[4], y - 12, "Matériel", 8.5, "gras", BLANC);
    t.texteCentre(pX[4], pW[4], y - 22.5, "nécessaire", 8.5, "gras", BLANC);
    y -= hdrH;
  };

  assurerEspace(hdrH + 40);
  drawProgHeader();

  for (const g of pe.criteresParCategorie) {
    const rawRows =
      g.criteres.length > 0
        ? g.criteres
        : [
            { intitule: "", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" },
            { intitule: "", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" },
          ];

    const prepared = rawRows.map((cr) => {
      const intLines = cr.intitule ? t.decouper(cr.intitule, 35) : [];
      const methLines = cr.methodologie ? t.decouper(cr.methodologie, 37) : [];
      const cfgLines = cr.configuration ? t.decouper(cr.configuration, 11) : [];
      const mesLines = cr.mesures ? t.decouper(cr.mesures, 15) : [];
      const matLines = cr.materielNecessaire ? t.decouper(cr.materielNecessaire, 15) : [];
      const nLines = Math.max(1, intLines.length + methLines.length, cfgLines.length, mesLines.length, matLines.length);
      return {
        cr,
        intLines,
        methLines,
        cfgLines,
        mesLines,
        matLines,
        rowH: Math.max(18, 8 + nLines * 10.5),
      };
    });

    // Regrouper par page pour que la cellule catégorie bleue (#2a6099) reste fusionnée verticalement par tronçon
    let idx = 0;
    while (idx < prepared.length) {
      if (y - prepared[idx]!.rowH < BOT_Y) {
        nouvellePage();
        drawProgHeader();
      }
      const chunkStart = idx;
      let chunkH = 0;
      while (idx < prepared.length && y - (chunkH + prepared[idx]!.rowH) >= BOT_Y) {
        chunkH += prepared[idx]!.rowH;
        idx++;
      }
      const catTop = y;
      // Cellule catégorie fusionnée #2a6099 texte blanc centré verticalement
      t.rect(pX[0], catTop - chunkH, pW[0], chunkH, PROG_BLUE, NOIR, 0.7);
      t.texteCentre(pX[0], pW[0], catTop - chunkH / 2 - 3, g.libelle, 8.5, "gras", BLANC);

      for (let j = chunkStart; j < idx; j++) {
        const pr = prepared[j]!;
        t.rect(pX[1], y - pr.rowH, pW[1], pr.rowH, BLANC, NOIR, 0.7);
        t.rect(pX[2], y - pr.rowH, pW[2], pr.rowH, BLANC, NOIR, 0.7);
        t.rect(pX[3], y - pr.rowH, pW[3], pr.rowH, BLANC, NOIR, 0.7);
        t.rect(pX[4], y - pr.rowH, pW[4], pr.rowH, BLANC, NOIR, 0.7);

        let ly = y - 11.5;
        pr.intLines.forEach((l) => {
          t.texte(pX[1] + 5, ly, l, 8.5, pr.methLines.length > 0 ? "gras" : "normal", NOIR);
          ly -= 10.5;
        });
        pr.methLines.forEach((l) => {
          t.texte(pX[1] + 5, ly, l, 8, "normal", NOIR);
          ly -= 10.5;
        });
        pr.cfgLines.forEach((l, li) => t.texteCentre(pX[2], pW[2], y - 11.5 - li * 10.5, l, 8.5, "normal", NOIR));
        pr.mesLines.forEach((l, li) => t.texteCentre(pX[3], pW[3], y - 11.5 - li * 10.5, l, 8.5, "normal", NOIR));
        pr.matLines.forEach((l, li) => t.texteCentre(pX[4], pW[4], y - 11.5 - li * 10.5, l, 8.5, "normal", NOIR));
        y -= pr.rowH;
      }
    }
  }
  y -= 14;

  // Définitions des 4 catégories (#666666 italique, libellé souligné)
  for (const g of pe.criteresParCategorie) {
    const descLines = t.decouper(g.description, 94);
    assurerEspace(16 + descLines.length * 12);
    const labelStr = `${g.titrePe} :`;
    t.texte(M, y, labelStr, 9, "italique", GRIS_DEF);
    ligneH(M, M + t.largeur(labelStr, 9), y - 2, GRIS_DEF, 0.5);
    y -= 13;
    for (const l of descLines) {
      t.texte(M, y, l, 9, "italique", GRIS_DEF);
      y -= 12;
    }
    y -= 4;
  }

  // ==================== PAGES SUIVANTES : SECTIONS 7 À 10 ====================
  nouvellePage();
  titreSection("7 - Objectifs calendaires");
  texteParagraphes(pe.objectifsCalendaires, aides.objectifsCalendaires);

  titreSection("8 - Contraintes chronologiques des essais");
  texteParagraphes(pe.contraintesChronologiques, aides.contraintesChronologiques);

  titreSection("9 - Convention de preuve entre les 2 parties");
  texteParagraphes(pe.conventionPreuve, aides.conventionPreuve);

  titreSection("10 - Annexes");
  texteParagraphes(pe.annexesTexte, "—");

  // ==================== REMPLISSAGE DYNAMIQUE DU SOMMAIRE (PAGE 4) ====================
  let tocY = TOP_Y - 8;
  t.texteSurPage(sommairePageIdx, M, tocY, "Sommaire", 15.5, "gras", NOIR);
  tocY -= 32;
  for (const ent of entreesSommaire) {
    if (tocY < BOT_Y + 10) break;
    const numStr = String(ent.page);
    const titleW = t.largeur(ent.titre, 10.5);
    const numW = t.largeur(numStr, 10.5);
    t.texteSurPage(sommairePageIdx, M, tocY, ent.titre, 10.5, "normal", NOIR);
    t.texteSurPage(sommairePageIdx, M + CW - numW, tocY, numStr, 10.5, "normal", NOIR);

    // Points de suite alignés entre le titre et le numéro de page
    const dotX0 = M + titleW + 8;
    const dotX1 = M + CW - numW - 8;
    if (dotX1 > dotX0 + 6) {
      for (let dx = dotX0; dx < dotX1; dx += 6.5) {
        t.texteSurPage(sommairePageIdx, dx, tocY, ".", 9.5, "normal", "0.45 0.45 0.45");
      }
    }
    tocY -= 20;
  }
}
