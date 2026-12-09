import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { DonneesDocumentPE, DonneesDocumentRE } from "@/lib/documents/types";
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

const LARGEURS_HELVETICA_GRAS: Record<string, number> = {
  " ": 278, "!": 333, '"': 474, "#": 556, $: 556, "%": 889, "&": 722, "'": 238,
  "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278,
  "0": 556, "1": 556, "2": 556, "3": 556, "4": 556, "5": 556, "6": 556, "7": 556,
  "8": 556, "9": 556, ":": 333, ";": 333, "<": 584, "=": 584, ">": 584, "?": 611,
  "@": 975, A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722,
  I: 278, J: 556, K: 722, L: 611, M: 833, N: 722, O: 778, P: 667, Q: 778,
  R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  "[": 333, "\\": 278, "]": 333, "^": 584, _: 556, "`": 333,
  a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278,
  j: 278, k: 556, l: 278, m: 889, n: 611, o: 611, p: 611, q: 611, r: 389,
  s: 556, t: 333, u: 611, v: 556, w: 778, x: 556, y: 556, z: 500,
  "–": 556, "—": 1000, "’": 278, "‘": 278, "°": 400, "·": 278,
};

/** Mesure la largeur réelle d'un texte rendu en Helvetica-Bold (WinAnsi) pour un alignement à droite précis. */
function largeurHelveticaGras(s: string, taille: number): number {
  let total = 0;
  for (const ch of s) {
    if (LARGEURS_HELVETICA_GRAS[ch] !== undefined) {
      total += LARGEURS_HELVETICA_GRAS[ch]!;
      continue;
    }
    const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    total += LARGEURS_HELVETICA_GRAS[base] ?? (ch >= "A" && ch <= "Z" ? 680 : 556);
  }
  return (total / 1000) * taille;
}

/**
 * Programme d'Évaluation (PE) multi-pages fidèle à `PE_Modele_BOULANGIX.odt` :
 *  - Page 1 : Couverture Tableau8 encadrée finement (#94a3b8), alignement droit exact, bloc #5983b0 & formes #355269
 *  - Page 2 : ÉVOLUTION DU DOCUMENT (Tableau9 blanc minimaliste)
 *  - Page 3 : NOM DU PRODUIT (#5983b0 sans bandeau), photos produit côte à côte, Tableau7 blanc centré
 *  - Page 4 : Sommaire dynamique avec points de suite
 *  - Page 5+ : Sections 1 à 6 (Tableau10 encadré, Config + Programme harmonisés #355269 / #eef3f8, définitions #666666)
 *  - Page suivante : Sections 7 à 10
 */
export function dessinerPePdf(t: ToilePdfMulti, pe: DonneesDocumentPE, celluleId?: string): void {
  dessinerEvaluationPdf(t, { type: "pe", pe }, celluleId);
}

/** Rapport d'Évaluation (RE) multi-pages fidèle à `RE_Modele_BOULANGIX.odt` (mêmes pages liminaires que le PE). */
export function dessinerRePdf(t: ToilePdfMulti, re: DonneesDocumentRE, celluleId?: string): void {
  dessinerEvaluationPdf(t, { type: "re", re }, celluleId);
}

interface LiminairesPdf {
  titreDocument: string;
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  evolutions: { edition: string; date: string; nature: string }[];
  nomProduit: string;
  photos: { dataUrl: string; legende: string }[];
  metaRows: [string, string, string][];
}

function dessinerEvaluationPdf(
  t: ToilePdfMulti,
  source: { type: "pe"; pe: DonneesDocumentPE } | { type: "re"; re: DonneesDocumentRE },
  celluleId?: string,
): void {
  const cfg = obtenirConfigCellule(celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const aides = cPe.aidesRedaction;
  const etiquette = cPe.couvertureEtiquettes;
  const lim: LiminairesPdf =
    source.type === "pe"
      ? {
          titreDocument: cPe.titre,
          auteur: source.pe.auteur,
          numeroDocument: source.pe.numeroDocument,
          titreEvaluation: source.pe.titreEvaluation || source.pe.nomProjet,
          evolutions: source.pe.evolutions,
          nomProduit: source.pe.nomProduit || source.pe.nomProjet,
          photos: source.pe.photos,
          metaRows: [
            ["Fabricant", source.pe.fabricant, "Nom du fabricant"],
            ["Références", source.pe.referencesProduit, "Référence fabricant"],
            ["Version testée", source.pe.versionTestee, "Version précise du produit"],
            ["Date des essais", source.pe.dateEssais, "jj / mm / aaaa"],
            ["Testeurs", source.pe.testeurs, "Noms des personnels ayant réalisé les tests"],
            ["Numéro de rapport", source.pe.numeroDocument, "AAAAMMJJ_RE_NOM"],
          ],
        }
      : {
          titreDocument: CONFIG_ORGANISATION.re.titre,
          auteur: source.re.auteur,
          numeroDocument: source.re.numeroDocument,
          titreEvaluation: source.re.titreEvaluation,
          evolutions: source.re.evolutions,
          nomProduit: source.re.nomProduit,
          photos: source.re.photos,
          metaRows: [
            ["Fabricant", source.re.fabricant, "Nom du fabricant"],
            ["Références", source.re.referencesProduit, "Référence fabricant"],
            ["Version testée", source.re.versionTestee, "Version précise du produit"],
            ["Date des essais", source.re.dateEssais, "jj / mm / aaaa"],
            ["Testeurs", source.re.testeurs, "Noms des PAX ayant réalisé les tests"],
            ["Numéro de rapport", source.re.numeroDocument, "AAAAMMJJ_RE_NOM"],
          ],
        };

  const BANDEAU = hexVersRgb(cPe.couleurs.bandeau); // #355269
  const ACCENT = hexVersRgb(cPe.couleurs.accent); // #5983b0
  const PROG_HDR = hexVersRgb(cPe.couleurs.tableauProgramme); // #355269
  const FOND_CAT = hexVersRgb(cPe.couleurs.fondTableau); // #eef3f8
  const BORD = hexVersRgb(cPe.couleurs.bordure); // #94a3b8
  const NOIR = "0 0 0";
  const BLANC = "1 1 1";
  const TEXTE_FONCE = "0.09 0.14 0.21";
  const TEXTE_SEC = "0.28 0.34 0.42";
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
    const w = style === "gras" ? largeurHelveticaGras(s, taille) : t.largeur(s, taille);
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

  // ==================== PAGE 1 : COUVERTURE (Tableau8 encadré finement) ====================
  const xDroite = M + CW;
  const leftW = 168;
  const rightW = CW - leftW; // 319pt
  const splitX = M + leftW;
  const rx = xDroite - 12;

  // Rangée 1 : Logo cellule à gauche | Entité, Programme D'ÉVALUATION, Auteur à droite
  const r1H = 128;
  const r1Bot = TOP_Y - r1H; // 658
  t.rect(M, r1Bot, leftW, r1H, BLANC, BORD, 0.65);
  t.rect(splitX, r1Bot, rightW, r1H, BLANC, BORD, 0.65);
  if (imLogo1) {
    t.cmd(`q 108 0 0 108 ${(M + (leftW - 108) / 2).toFixed(1)} ${(r1Bot + 10).toFixed(1)} cm ${imLogo1} Do Q`);
  }
  texteDroite(rx, TOP_Y - 28, cfg.identite.entite, 12, "gras", NOIR);
  texteDroite(rx, TOP_Y - 64, lim.titreDocument, 20, "gras", NOIR);
  texteDroite(rx, TOP_Y - 96, `Auteur : ${lim.auteur || "—"}`, 11, "gras", NOIR);

  // Rangée 2 : Mini logo + slogan à gauche | Document, N°, Sigle à droite
  const r2H = 70;
  const r2Bot = r1Bot - r2H; // 588
  t.rect(M, r2Bot, leftW, r2H, BLANC, BORD, 0.65);
  t.rect(splitX, r2Bot, rightW, r2H, BLANC, BORD, 0.65);
  if (imLogo2) {
    t.cmd(`q 24 0 0 24 ${(M + 10).toFixed(1)} ${(r2Bot + 23).toFixed(1)} cm ${imLogo2} Do Q`);
  }
  t.texte(M + 40, r2Bot + 31, cfg.identite.slogan, 9.5, "italique", NOIR);
  texteDroite(rx, r1Bot - 20, cfg.identite.documentCellule, 10.5, "gras", NOIR);
  texteDroite(rx, r1Bot - 40, `N°  ${lim.numeroDocument || "AAAAMMJJ_RE_NOM"}`, 10.5, "gras", NOIR);
  texteDroite(rx, r1Bot - 59, cfg.identite.sigleCellule, 10.5, "gras", NOIR);

  // Rangée 3 : Titre de l'évaluation pleine largeur
  const evalTitreLignes = t.decouper(lim.titreEvaluation, 64).slice(0, 2);
  const evalH = Math.max(46, 22 + evalTitreLignes.length * 18);
  const row3Bot = r2Bot - evalH;
  t.rect(M, row3Bot, CW, evalH, BLANC, BORD, 0.65);
  let evalY = evalTitreLignes.length === 1 ? r2Bot - evalH / 2 - 4 : r2Bot - 22;
  for (const l of evalTitreLignes) {
    t.texte(M + 12, evalY, l, 13, "gras", NOIR);
    evalY -= 18;
  }

  // Rangée 4 (Tableau8.A8) : bloc #5983b0 + formes #355269 contenues à l'intérieur + collage + logo rond + 4 étiquettes
  const boxY = 62;
  const boxTop = row3Bot;
  const boxH = boxTop - boxY;
  t.rect(M, boxY, CW, boxH, ACCENT);

  // Forme 3 : rectangle #355269 flush en bas à gauche
  t.rect(M, boxY, 258, 146, BANDEAU);

  // Forme 2 : triangle rectangle #355269 flush en haut à droite (sans déborder dans la rangée 3)
  const triLeft = xDroite - 236;
  const triBot = boxTop - 166;
  t.cmd(
    `q ${BANDEAU} rg ${triLeft.toFixed(1)} ${boxTop.toFixed(1)} m ${xDroite.toFixed(1)} ${boxTop.toFixed(1)} l ${xDroite.toFixed(1)} ${triBot.toFixed(1)} l h f Q`,
  );

  // Collage central
  const colW = 356;
  const colH = 324;
  const colX = M + (CW - colW) / 2;
  const colY = boxY + (boxH - colH) / 2;
  if (imCouv) {
    t.cmd(`q ${colW.toFixed(1)} 0 0 ${colH.toFixed(1)} ${colX.toFixed(1)} ${colY.toFixed(1)} cm ${imCouv} Do Q`);
  }

  // Logo rond central détouré en Bézier circulaire au-dessus du collage
  if (imLogo1) {
    dessinerImageCirculaire(t, imLogo1, M + CW / 2, boxY + boxH / 2, 54);
  }

  // 4 étiquettes blanches en gras sur les quadrants
  const coordsEtiq: [string, number, number][] = [
    [etiquette[0], colX + 16, colY + colH - 36],
    [etiquette[1], colX + colW - 88, colY + colH - 44],
    [etiquette[2], colX + 16, colY + 30],
    [etiquette[3], colX + colW - 96, colY + 30],
  ];
  for (const [label, lx, ly] of coordsEtiq) {
    t.texte(lx + 0.8, ly - 0.8, label, 10, "gras", NOIR);
    t.texte(lx, ly, label, 10, "gras", BLANC);
  }

  // Contour fin extérieur de la rangée 4 par-dessus les formes
  t.cmd(`q ${BORD} RG 0.65 w ${M.toFixed(1)} ${boxY.toFixed(1)} ${CW.toFixed(1)} ${boxH.toFixed(1)} re S Q`);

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

  const evolRows = [...lim.evolutions];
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
  t.texteCentre(M, CW, y, lim.nomProduit || "NOM DU PRODUIT", 21, "normal", ACCENT);
  y -= 38;

  const photosValides: { ref: string; w: number; h: number; legende: string }[] = [];
  lim.photos.forEach((ph, i) => {
    const img = decoderImageDataUrl(ph.dataUrl);
    if (!img || img.ext !== "jpg") return;
    const ref = t.image(`ImPeProd${i + 1}`, img);
    const maxW = lim.photos.length === 1 ? 260 : 230;
    const maxH = lim.photos.length === 1 ? 210 : 195;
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
  const metaRows = lim.metaRows;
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
  const entreesSommaire: { titre: string; page: number; niveau?: 2 }[] = [];

  // ==================== PAGES 5+ : SECTIONS 1 À 10 ====================
  nouvellePage();

  const titreSection = (titre: string) => {
    assurerEspace(38);
    entreesSommaire.push({ titre, page: t.pageCouranteIndex() + 1 });
    t.texte(M, y - 4, titre, 14, "gras", BANDEAU);
    y -= 24;
  };
  const sousTitreSection = (titre: string) => {
    assurerEspace(40);
    entreesSommaire.push({ titre, page: t.pageCouranteIndex() + 1, niveau: 2 });
    t.texte(M + 18, y - 4, titre, 11.5, "italique", BANDEAU);
    y -= 20;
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

  // ==================== CORPS DU RAPPORT D'ÉVALUATION (RE) ====================
  function dessinerCorpsRe(re: DonneesDocumentRE) {
    const cRe = CONFIG_ORGANISATION.re;
    const sec = cRe.sections;
    const ar = cRe.aidesRedaction;
    const BLEU_FOURN = hexVersRgb("#2a6099");
    const pdfTxt = (x: string) => x.replaceAll("−", "-");
    const note = (n: number | null, sur: number) =>
      n !== null ? `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/${sur}` : `/${sur}`;

    const texteOuAide = (texte: string, aide: string) => {
      if (texte.trim()) {
        texteParagraphes(texte, "");
        return;
      }
      for (const l of t.decouper(aide, 96)) {
        assurerEspace(14);
        t.texte(M, y, l, 9.5, "italique", PLACEHOLDER);
        y -= 13;
      }
      y -= 8;
    };
    const puces = (items: string[], vide: string, retrait = 30) => {
      for (const d of items.length > 0 ? items : [vide]) {
        t.decouper(d, 80).forEach((l, i) => {
          assurerEspace(14);
          if (i === 0) t.texte(M + retrait - 10, y, "•", 10, "normal", NOIR);
          t.texte(M + retrait, y, l, 10, "normal", NOIR);
          y -= 14;
        });
      }
      y -= 4;
    };
    const disque = (cx: number, cy: number, r: number, rgb: string) => {
      const k = 0.55228475 * r;
      const f = (n: number) => n.toFixed(2);
      t.cmd(
        `q ${rgb} rg ${f(cx)} ${f(cy + r)} m ${f(cx + k)} ${f(cy + r)} ${f(cx + r)} ${f(cy + k)} ${f(cx + r)} ${f(cy)} c ${f(cx + r)} ${f(cy - k)} ${f(cx + k)} ${f(cy - r)} ${f(cx)} ${f(cy - r)} c ${f(cx - k)} ${f(cy - r)} ${f(cx - r)} ${f(cy - k)} ${f(cx - r)} ${f(cy)} c ${f(cx - r)} ${f(cy + k)} ${f(cx - k)} ${f(cy + r)} ${f(cx)} ${f(cy + r)} c f Q`,
      );
    };

    type Paragraphe = { texte: string; style?: StylePdfMulti; rgb?: string };
    /** `paras` : contenu multi-couleurs (un paragraphe par auteur), prioritaire sur `texte`. */
    type Cellule = { texte: string; centre?: boolean; style?: StylePdfMulti; rgb?: string; fond?: string; paras?: Paragraphe[] };
    /** Tableau à bordures noires fines ; l'en-tête est répété en cas de saut de page. */
    const tableau = (x0: number, largeurs: number[], entete: Cellule[] | null, lignesT: Cellule[][]) => {
      const taille = 9;
      const prep = (row: Cellule[]) => {
        const ls = row.map((c, ci) => {
          const largeur = Math.max(6, Math.floor((largeurs[ci]! - 8) / 4.9));
          const paras: Paragraphe[] = c.paras ?? [{ texte: c.texte, style: c.style, rgb: c.rgb }];
          const res = paras.flatMap((pa) =>
            pa.texte ? t.decouper(pdfTxt(pa.texte), largeur).map((l) => ({ l, style: pa.style ?? c.style, rgb: pa.rgb ?? c.rgb })) : [],
          );
          return res.length > 0 ? res : [{ l: "", style: c.style, rgb: c.rgb }];
        });
        return { row, ls, h: Math.max(18, 8 + Math.max(...ls.map((l) => l.length)) * 11) };
      };
      const dessinerLigne = (lp: ReturnType<typeof prep>) => {
        let x = x0;
        lp.row.forEach((c, ci) => {
          const w = largeurs[ci]!;
          t.rect(x, y - lp.h, w, lp.h, c.fond ?? BLANC, NOIR, 0.5);
          lp.ls[ci]!.forEach(({ l, style, rgb }, li) => {
            const py = y - 12 - li * 11;
            if (c.centre) t.texteCentre(x, w, py, l, taille, style ?? "normal", rgb ?? NOIR);
            else t.texte(x + 4, py, l, taille, style ?? "normal", rgb ?? NOIR);
          });
          x += w;
        });
        y -= lp.h;
      };
      const ent = entete ? prep(entete) : null;
      const corps = lignesT.map(prep);
      assurerEspace((ent?.h ?? 0) + (corps[0]?.h ?? 0) + 4);
      if (ent) dessinerLigne(ent);
      for (const lp of corps) {
        if (y - lp.h < BOT_Y) {
          nouvellePage();
          if (ent) dessinerLigne(ent);
        }
        dessinerLigne(lp);
      }
      y -= 12;
    };

    // 1 à 5
    titreSection(`1. ${sec.destinataires}`);
    t.texte(M, y, "Diffusion externe :", 10, "normal", NOIR);
    y -= 15;
    puces(re.destinatairesExternes, "A REMPLIR");
    t.texte(M, y, "Diffusion interne :", 10, "normal", NOIR);
    y -= 15;
    puces(re.destinatairesInternes, "A REMPLIR");
    y -= 6;

    titreSection(`2. ${sec.references}`);
    if (re.referencesDoc.length > 0) {
      re.referencesDoc.forEach((r, i) => {
        for (const l of t.decouper(`[${i + 1}] ${r}`, 86)) {
          assurerEspace(14);
          t.texte(M, y, l, 10, "normal", NOIR);
          y -= 14;
        }
      });
    } else {
      t.texte(M, y, "—", 10, "normal", NOIR);
      y -= 14;
    }
    y -= 10;

    titreSection(`3. ${sec.abreviations}`);
    tableau(
      M + CW * 0.05,
      [CW * 0.9 * 0.35, CW * 0.9 * 0.65],
      [
        { texte: "Sigle", centre: true, style: "gras" },
        { texte: "Signification", centre: true, style: "gras" },
      ],
      (re.abreviations.length > 0 ? re.abreviations : [{ sigle: "", signification: "" }]).map((a) => [
        { texte: a.sigle, centre: true, style: "gras" },
        { texte: a.signification },
      ]),
    );

    titreSection(`4. ${sec.contexte}`);
    texteOuAide(re.contexteGeneral, ar.contexteGeneral);
    titreSection(`5. ${sec.description}`);
    texteOuAide(re.descriptionMateriel, ar.descriptionMateriel);

    // 6. Résultats détaillés des essais
    nouvellePage();
    titreSection(`6. ${sec.resultats}`);
    texteOuAide(re.introductionResultats, ar.resultats);
    if (re.legendeCommentaires.length > 0) {
      assurerEspace(16);
      t.texte(M, y, "Légende des commentaires :", 8.5, "normal", "0.28 0.33 0.41");
      let lx = M + 118;
      for (const l of re.legendeCommentaires) {
        const larg = l.libelle.length * 4.4 + 16;
        if (lx + larg > M + CW) {
          y -= 12;
          assurerEspace(14);
          lx = M + 118;
        }
        t.rect(lx, y - 1, 6, 6, hexVersRgb(l.couleur), hexVersRgb(l.couleur), 0.1);
        t.texte(lx + 9, y, pdfTxt(l.libelle), 8.5, "gras", hexVersRgb(l.couleur));
        lx += larg;
      }
      y -= 16;
    }
    re.categories.forEach((cat, ci) => {
      sousTitreSection(`6.${ci + 1}.   ${cat.titre}`);
      texteOuAide(cat.description, ar.descriptionCategorie);
      const lignesCat = cat.criteres.length > 0 ? cat.criteres : [{ intitule: "", note: null, resume: "", commentaires: [] }];
      tableau(
        M,
        [110, 56, CW - 166],
        [
          { texte: cat.colonneLibre === "Mesure" ? "Critère" : "Critères", centre: true, style: "gras" },
          { texte: "Note /5", centre: true, style: "gras" },
          { texte: cat.colonneLibre, centre: true, style: "gras" },
        ],
        lignesCat.map((cr) => [
          { texte: cr.intitule },
          { texte: note(cr.note, 5), centre: true },
          {
            texte: "",
            paras: [
              ...cr.resume.split(/\r?\n/).map((l) => ({ texte: l })),
              ...cr.commentaires.map((c) => ({ texte: `${c.etiquette} : ${c.texte}`, rgb: hexVersRgb(c.couleur) })),
            ],
          },
        ]),
      );
    });

    // 7. Fournisseur / Coût / MCO
    nouvellePage();
    titreSection(`7. ${sec.fournisseur}`);
    texteOuAide(re.texteFournisseur, ar.fournisseur);
    tableau(
      M + (CW - 350) / 2,
      [100, 250],
      null,
      re.fournisseur.map((f) => [
        { texte: `${f.libelle} :${f.cle === "prixTTC" ? "  TTC" : ""}`, fond: BLEU_FOURN, rgb: BLANC },
        { texte: f.valeur },
      ]),
    );

    titreSection(`8. ${sec.marche}`);
    texteOuAide(re.comparatifMarche, ar.comparatifMarche);

    titreSection(`9. ${sec.comparatif}`);
    texteParagraphes(
      re.comparatif.sansMaterielActuel
        ? "Aucun matériel équivalent n’est actuellement en dotation."
        : `${ar.comparatif}${re.comparatif.materielActuel ? ` Matériel actuel : ${re.comparatif.materielActuel}.` : ""}`,
      "",
    );
    const niveau = (n: number | null): Cellule => {
      const e = cRe.echelleComparatif.find((x) => x.valeur === n);
      return e
        ? { texte: e.symbole, centre: true, style: "gras", rgb: hexVersRgb(e.couleur) }
        : { texte: "- / +", centre: true, rgb: "0.5 0.5 0.5" };
    };
    const tiers = CW / 3;
    tableau(
      M,
      [tiers, tiers, tiers],
      [
        { texte: "Critère", centre: true, style: "gras" },
        { texte: "Matériel actuel", centre: true, style: "gras" },
        { texte: "Nouveau matériel", centre: true, style: "gras" },
      ],
      re.comparatif.lignes.map((l) => [
        { texte: l.libelle },
        re.comparatif.sansMaterielActuel ? { texte: "Sans objet", centre: true, rgb: "0.5 0.5 0.5" } : niveau(l.actuel),
        niveau(l.nouveau),
      ]),
    );

    // 10. Synthèse des notes
    nouvellePage();
    titreSection(`10. ${sec.synthese}`);
    texteOuAide("", ar.synthese);
    tableau(
      M,
      [130, 80],
      [
        { texte: "Critère", centre: true, style: "gras" },
        { texte: "Note /10", centre: true, style: "gras" },
      ],
      re.synthese.lignes.map((l) => [{ texte: l.libelle }, { texte: note(l.note, 10), centre: true }]),
    );
    tableau(M, [130, 80], null, [
      [
        { texte: "Note finale", style: "gras" },
        { texte: note(re.synthese.noteFinale, 10), centre: true, style: "gras" },
      ],
    ]);

    // 11. Conclusion
    titreSection(`11. ${sec.conclusion}`);
    const etiquetteConclusion = (libelle: string, fond: string | null) => {
      assurerEspace(40);
      t.texte(M + 8, y, "•", 10, "normal", NOIR);
      if (fond) {
        const w = t.largeur(libelle, 10) + 12;
        t.rect(M + 20, y - 3.5, w, 14, fond);
        t.texte(M + 24, y, libelle, 10, "gras", BLANC);
      } else {
        t.texte(M + 20, y, libelle, 10, "gras", NOIR);
      }
      y -= 18;
    };
    etiquetteConclusion("Points forts :", hexVersRgb(cRe.decisions.FAVORABLE.couleur));
    if (re.pointsForts.length > 0) puces(re.pointsForts, "", 40);
    else texteOuAide("", ar.pointsForts);
    etiquetteConclusion("Limites :", hexVersRgb(cRe.decisions.DEFAVORABLE.couleur));
    if (re.limites.length > 0) puces(re.limites, "", 40);
    else texteOuAide("", ar.limites);
    etiquetteConclusion("Préconisations :", null);
    texteOuAide(re.preconisations, ar.preconisations);
    etiquetteConclusion("Décision :", null);
    (Object.keys(cRe.decisions) as (keyof typeof cRe.decisions)[]).forEach((cle) => {
      const d = cRe.decisions[cle];
      const actif = re.decision === cle;
      assurerEspace(30);
      disque(M + 14, y + 3.5, 6, actif ? hexVersRgb(d.couleur) : "0.82 0.84 0.86");
      t.texte(M + 28, y, `${d.libelle}${cle !== "FAVORABLE" ? " :" : ""}`, 10, actif ? "gras" : "normal", actif ? NOIR : "0.6 0.62 0.66");
      y -= 15;
      if (actif && (re.justification || cle !== "FAVORABLE")) {
        for (const l of t.decouper(re.justification || ar.decision, 86)) {
          assurerEspace(14);
          t.texte(M + 28, y, l, 9.5, re.justification ? "normal" : "italique", re.justification ? NOIR : PLACEHOLDER);
          y -= 13;
        }
      }
      y -= 6;
    });

    // 12. Annexes
    nouvellePage();
    titreSection(`12. ${sec.annexes}`);
    if (re.annexesTexte) texteParagraphes(re.annexesTexte, "");
  }

  if (source.type === "re") {
    dessinerCorpsRe(source.re);
  } else {
    const pe = source.pe;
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

    // 3 - Abréviations (Tableau10 encadré avec en-tête Sigle | Signification)
    titreSection("3 - Abréviations");
    const abW1 = 122;
    const abW2 = CW - abW1;
    const abrevRows =
      pe.abreviations.length > 0
        ? pe.abreviations
        : [
            { sigle: "", signification: "" },
            { sigle: "", signification: "" },
          ];
    assurerEspace(42);
    t.rect(M, y - 20, abW1, 20, BANDEAU, BORD, 0.55);
    t.texteCentre(M, abW1, y - 13, "Sigle", 9, "gras", BLANC);
    t.rect(M + abW1, y - 20, abW2, 20, BANDEAU, BORD, 0.55);
    t.texte(M + abW1 + 8, y - 13, "Signification", 9, "gras", BLANC);
    y -= 20;

    for (const a of abrevRows) {
      const sigLines = a.sigle ? t.decouper(a.sigle, 18) : [];
      const descLines = a.signification ? t.decouper(a.signification, 64) : [];
      const nL = Math.max(1, sigLines.length, descLines.length);
      const rH = Math.max(20, 8 + nL * 11);
      assurerEspace(rH + 4);
      t.rect(M, y - rH, abW1, rH, BLANC, BORD, 0.55);
      t.rect(M + abW1, y - rH, abW2, rH, BLANC, BORD, 0.55);
      sigLines.forEach((l, li) => t.texteCentre(M, abW1, y - 13 - li * 11, l, 9, "gras", TEXTE_FONCE));
      descLines.forEach((l, li) => t.texte(M + abW1 + 8, y - 13 - li * 11, l, 9, "normal", TEXTE_SEC));
      y -= rH;
    }
    y -= 12;

    // 4 - Contexte général
    titreSection("4 - Contexte général");
    texteParagraphes(pe.contexteGeneral, aides.contexteGeneral);

    // 5 - Description du matériel
    titreSection("5 - Description du matériel");
    texteParagraphes(pe.descriptionMateriel, aides.descriptionMateriel);

    // 6 - Programme détaillé des essais
    titreSection("6 - Programme détaillé des essais");
    texteParagraphes(pe.objectifGeneral, aides.programmeEssais);

    // Tableau Config (Object 2) centré 430pt, sans lignes vides inutiles si renseigné
    const cfgCols = [100, 145, 185] as const;
    const cfgW = cfgCols[0] + cfgCols[1] + cfgCols[2];
    const cfgX = M + (CW - cfgW) / 2;
    const cfgX0 = cfgX;
    const cfgX1 = cfgX + cfgCols[0];
    const cfgX2 = cfgX1 + cfgCols[1];
    const cfgRows =
      pe.configurations.length > 0 ? pe.configurations : [{ numero: "", produit: "", nom: "" }];

    assurerEspace(22 + cfgRows.length * 20 + 14);
    const cfgHdrs: [string, number, number][] = [
      ["N° de configuration", cfgX0, cfgCols[0]],
      ["Produit", cfgX1, cfgCols[1]],
      ["Nom", cfgX2, cfgCols[2]],
    ];
    for (const [h, cx, cw] of cfgHdrs) {
      t.rect(cx, y - 22, cw, 22, PROG_HDR, BORD, 0.55);
      t.texteCentre(cx, cw, y - 14.5, h, 8.5, "gras", BLANC);
    }
    y -= 22;

    for (const cf of cfgRows) {
      const numL = cf.numero ? t.decouper(cf.numero, 17) : [];
      const prodL = cf.produit ? t.decouper(cf.produit, 26) : [];
      const nomL = cf.nom ? t.decouper(cf.nom, 34) : [];
      const nL = Math.max(1, numL.length, prodL.length, nomL.length);
      const rowH = Math.max(20, 8 + nL * 10.5);
      assurerEspace(rowH + 4);
      t.rect(cfgX0, y - rowH, cfgCols[0], rowH, BLANC, BORD, 0.55);
      t.rect(cfgX1, y - rowH, cfgCols[1], rowH, BLANC, BORD, 0.55);
      t.rect(cfgX2, y - rowH, cfgCols[2], rowH, BLANC, BORD, 0.55);
      numL.forEach((l, li) => t.texteCentre(cfgX0, cfgCols[0], y - 13 - li * 10.5, l, 8.5, "gras", TEXTE_FONCE));
      prodL.forEach((l, li) => t.texteCentre(cfgX1, cfgCols[1], y - 13 - li * 10.5, l, 8.5, "normal", TEXTE_FONCE));
      nomL.forEach((l, li) => t.texteCentre(cfgX2, cfgCols[2], y - 13 - li * 10.5, l, 8.5, "normal", TEXTE_SEC));
      y -= rowH;
    }
    y -= 16;

    // Programme détaillé harmonisé : en-tête uniforme #355269, catégories #eef3f8 texte #355269, bordures #94a3b8
    const pW = [64, 200, 63, 78, 82] as const; // somme = 487 = CW
    const pX = [M, M + pW[0], M + pW[0] + pW[1], M + pW[0] + pW[1] + pW[2], M + pW[0] + pW[1] + pW[2] + pW[3]] as const;
    const hdrH = 26;

    const drawProgHeader = () => {
      t.rect(pX[0], y - hdrH, pW[0], hdrH, PROG_HDR, BORD, 0.55);
      t.texteCentre(pX[0], pW[0], y - 16, "Item", 8.5, "gras", BLANC);

      t.rect(pX[1], y - hdrH, pW[1], hdrH, PROG_HDR, BORD, 0.55);
      t.texteCentre(pX[1], pW[1], y - 11, "Essais", 8.5, "gras", BLANC);
      t.texteCentre(pX[1], pW[1], y - 21.5, "(méthodologie/description)", 8, "gras", BLANC);

      t.rect(pX[2], y - hdrH, pW[2], hdrH, PROG_HDR, BORD, 0.55);
      t.texteCentre(pX[2], pW[2], y - 16, "Configuration", 8, "gras", BLANC);

      t.rect(pX[3], y - hdrH, pW[3], hdrH, PROG_HDR, BORD, 0.55);
      t.texteCentre(pX[3], pW[3], y - 11, "Mesures /", 8.5, "gras", BLANC);
      t.texteCentre(pX[3], pW[3], y - 21.5, "relevés", 8.5, "gras", BLANC);

      t.rect(pX[4], y - hdrH, pW[4], hdrH, PROG_HDR, BORD, 0.55);
      t.texteCentre(pX[4], pW[4], y - 11, "Matériel", 8.5, "gras", BLANC);
      t.texteCentre(pX[4], pW[4], y - 21.5, "nécessaire", 8.5, "gras", BLANC);
      y -= hdrH;
    };

    assurerEspace(hdrH + 40);
    drawProgHeader();

    for (const g of pe.criteresParCategorie) {
      const rawRows =
        g.criteres.length > 0
          ? g.criteres
          : [{ intitule: "", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" }];

      const prepared = rawRows.map((cr) => {
        const intLines = cr.intitule ? t.decouper(cr.intitule, 36) : [];
        const methLines = cr.methodologie ? t.decouper(cr.methodologie, 38) : [];
        const cfgLines = cr.configuration ? t.decouper(cr.configuration, 11) : [];
        const mesLines = cr.mesures ? t.decouper(cr.mesures, 14) : [];
        const matLines = cr.materielNecessaire ? t.decouper(cr.materielNecessaire, 15) : [];
        const nLines = Math.max(1, intLines.length + methLines.length, cfgLines.length, mesLines.length, matLines.length);
        const sepGap = intLines.length > 0 && methLines.length > 0 ? 2 : 0;
        return {
          cr,
          intLines,
          methLines,
          cfgLines,
          mesLines,
          matLines,
          sepGap,
          rowH: Math.max(22, 10 + sepGap + nLines * 10.5),
        };
      });

      // Éviter de couper une catégorie entre deux pages si elle tient entière sur une page
      const totalCatH = prepared.reduce((s, r) => s + r.rowH, 0);
      if (totalCatH <= TOP_Y - BOT_Y - hdrH && y - totalCatH < BOT_Y) {
        nouvellePage();
        drawProgHeader();
      }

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
        // Cellule catégorie fusionnée #eef3f8 texte #355269 centré verticalement
        t.rect(pX[0], catTop - chunkH, pW[0], chunkH, FOND_CAT, BORD, 0.55);
        t.texteCentre(pX[0], pW[0], catTop - chunkH / 2 - 3, g.libelle, 8.5, "gras", BANDEAU);

        for (let j = chunkStart; j < idx; j++) {
          const pr = prepared[j]!;
          t.rect(pX[1], y - pr.rowH, pW[1], pr.rowH, BLANC, BORD, 0.55);
          t.rect(pX[2], y - pr.rowH, pW[2], pr.rowH, BLANC, BORD, 0.55);
          t.rect(pX[3], y - pr.rowH, pW[3], pr.rowH, BLANC, BORD, 0.55);
          t.rect(pX[4], y - pr.rowH, pW[4], pr.rowH, BLANC, BORD, 0.55);

          let ly = y - 12.5;
          pr.intLines.forEach((l) => {
            t.texte(pX[1] + 6, ly, l, 8.5, pr.methLines.length > 0 ? "gras" : "normal", TEXTE_FONCE);
            ly -= 10.5;
          });
          ly -= pr.sepGap;
          pr.methLines.forEach((l) => {
            t.texte(pX[1] + 6, ly, l, 8, "normal", TEXTE_SEC);
            ly -= 10.5;
          });
          pr.cfgLines.forEach((l, li) => t.texteCentre(pX[2], pW[2], y - 12.5 - li * 10.5, l, 8.5, "normal", TEXTE_FONCE));
          pr.mesLines.forEach((l, li) => t.texteCentre(pX[3], pW[3], y - 12.5 - li * 10.5, l, 8.5, "normal", TEXTE_FONCE));
          pr.matLines.forEach((l, li) => t.texteCentre(pX[4], pW[4], y - 12.5 - li * 10.5, l, 8.5, "normal", TEXTE_FONCE));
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
  }

  // ==================== REMPLISSAGE DYNAMIQUE DU SOMMAIRE (PAGE 4) ====================
  let tocY = TOP_Y - 8;
  t.texteSurPage(sommairePageIdx, M, tocY, "Sommaire", 15.5, "gras", NOIR);
  tocY -= 32;
  for (const ent of entreesSommaire) {
    if (tocY < BOT_Y + 10) break;
    const numStr = String(ent.page);
    const xTitre = ent.niveau === 2 ? M + 18 : M;
    const titleW = t.largeur(ent.titre, 10.5) + (xTitre - M);
    const numW = t.largeur(numStr, 10.5);
    t.texteSurPage(sommairePageIdx, xTitre, tocY, ent.titre, 10.5, "normal", NOIR);
    t.texteSurPage(sommairePageIdx, M + CW - numW, tocY, numStr, 10.5, "normal", NOIR);

    // Points de suite alignés entre le titre et le numéro de page
    const dotX0 = M + titleW + 8;
    const dotX1 = M + CW - numW - 8;
    if (dotX1 > dotX0 + 6) {
      for (let dx = dotX0; dx < dotX1; dx += 6.5) {
        t.texteSurPage(sommairePageIdx, dx, tocY, ".", 9.5, "normal", "0.45 0.45 0.45");
      }
    }
    tocY -= ent.niveau === 2 ? 17 : 20;
  }
}
