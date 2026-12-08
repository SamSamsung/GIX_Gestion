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
  texte: (x: number, y: number, s: string, taille?: number, style?: StylePdfMulti, rgb?: string) => void;
  texteCentre: (
    x: number,
    w: number,
    y: number,
    s: string,
    taille?: number,
    style?: StylePdfMulti,
    rgb?: string,
  ) => void;
  texteSurPage: (
    pageIdx: number,
    x: number,
    y: number,
    s: string,
    taille?: number,
    style?: StylePdfMulti,
    rgb?: string,
  ) => void;
  rect: (x: number, y: number, w: number, h: number, fillRgb: string, strokeRgb?: string, strokeWidth?: number) => void;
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

/**
 * Dessine le Programme d'Évaluation (PE) multi-pages dans une toile PDF.
 */
export function dessinerPePdf(t: ToilePdfMulti, pe: DonneesDocumentPE, celluleId?: string): void {
  const cfg = obtenirConfigCellule(celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const NAVY = hexVersRgb(cPe.couleurs.bandeau);
  const ACCENT = hexVersRgb(cPe.couleurs.accent);
  const FOND_TBL = hexVersRgb(cPe.couleurs.fondTableau);
  const BORD = "0.25 0.30 0.38";
  const NOIR = "0.06 0.09 0.14";
  const GRIS = "0.22 0.27 0.35";

  const M = 44;
  const CW = t.W - 2 * M;
  const TOP_Y = t.H - 58;
  const BOT_Y = 52;
  let y = t.H - 42;

  const nouvellePage = () => {
    t.nouvellePage();
    y = TOP_Y;
  };
  const assurerEspace = (h: number) => {
    if (y - h < BOT_Y) nouvellePage();
  };

  // --- PAGE 1 : COUVERTURE ---
  const logoCelluleImg = chargerImageConfig(cfg.images.logoCellulePdf);
  const logoEntiteImg = chargerImageConfig(cfg.images.logoEntitePdf);
  const couvImg = chargerImageConfig(cfg.images.peCouverturePdf);
  const imLogo1 =
    logoCelluleImg && logoCelluleImg.ext === "jpg"
      ? t.image("ImPeLogo1", logoCelluleImg)
      : null;
  const imLogo2 =
    logoEntiteImg && logoEntiteImg.ext === "jpg"
      ? t.image("ImPeLogo2", logoEntiteImg)
      : null;
  const imCouv = couvImg && couvImg.ext === "jpg" ? t.image("ImPeCouv", couvImg) : null;

  if (imLogo1) {
    t.cmd(`q 118 0 0 118 ${(M + 8).toFixed(1)} ${(y - 118).toFixed(1)} cm ${imLogo1} Do Q`);
  }

  const texteDroite = (py: number, txt: string, taille: number, style: StylePdfMulti, rgb = NOIR) => {
    const w = t.largeur(txt, taille);
    t.texte(Math.max(M + 140, M + CW - w), py, txt, taille, style, rgb);
  };

  texteDroite(y - 12, cfg.identite.entite, 11, "gras");
  texteDroite(y - 48, cPe.titre, 19, "gras");
  texteDroite(y - 78, `Auteur : ${pe.auteur || "—"}`, 10, "gras", GRIS);
  texteDroite(y - 102, cfg.identite.documentCellule, 9.5, "gras");
  texteDroite(y - 122, `N° ${pe.numeroDocument}`, 9.5, "gras");
  texteDroite(y - 142, cfg.identite.sigleCellule, 9.5, "gras");

  if (imLogo2) {
    t.cmd(`q 22 0 0 22 ${(M + 8).toFixed(1)} ${(y - 156).toFixed(1)} cm ${imLogo2} Do Q`);
  }
  t.texte(M + 36, y - 148, cfg.identite.slogan, 9.5, "italique", GRIS);

  y -= 188;
  const titreEvalLines = t.decouper(pe.titreEvaluation || pe.nomProjet, 72).slice(0, 3);
  for (const l of titreEvalLines) {
    t.texte(M, y, l, 11.5, "gras", NOIR);
    y -= 16;
  }
  y -= 10;

  // Bloc graphique bleu de couverture
  const boxH = Math.max(260, y - BOT_Y - 24);
  const boxY = y - boxH;
  t.rect(M, boxY, CW, boxH, ACCENT);
  // Bande décorative marine en haut à droite & bas à gauche
  t.rect(M + CW * 0.42, y - 55, CW * 0.58, 55, NAVY);
  t.rect(M, boxY, CW * 0.45, 58, NAVY);

  if (imCouv && couvImg) {
    const pad = 34;
    const maxW = CW - 2 * pad;
    const maxH = boxH - 2 * pad;
    const ratio = couvImg.width / Math.max(1, couvImg.height);
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    const cx = M + (CW - drawW) / 2;
    const cy = boxY + (boxH - drawH) / 2;
    t.cmd(`q ${drawW.toFixed(1)} 0 0 ${drawH.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)} cm ${imCouv} Do Q`);
  }

  // --- PAGE 2 : ÉVOLUTION DU DOCUMENT + PRODUIT + PHOTOS ---
  nouvellePage();
  t.texte(M, y, "ÉVOLUTION DU DOCUMENT", 11.5, "gras", NAVY);
  y -= 16;

  const evW = [64, 96, CW - 160];
  t.rect(M, y - 18, evW[0]!, 18, NAVY, BORD, 0.7);
  t.texte(M + 6, y - 12.5, "Édition", 9, "gras", "1 1 1");
  t.rect(M + evW[0]!, y - 18, evW[1]!, 18, NAVY, BORD, 0.7);
  t.texte(M + evW[0]! + 6, y - 12.5, "Date", 9, "gras", "1 1 1");
  t.rect(M + evW[0]! + evW[1]!, y - 18, evW[2]!, 18, NAVY, BORD, 0.7);
  t.texte(M + evW[0]! + evW[1]! + 6, y - 12.5, "Nature de la modification", 9, "gras", "1 1 1");
  y -= 18;

  const evRows = [...pe.evolutions];
  while (evRows.length < 3) evRows.push({ edition: "", date: "", nature: "" });
  for (const e of evRows.slice(0, 6)) {
    const c1 = e.edition ? t.decouper(e.edition, 10).slice(0, 2) : [];
    const c2 = e.date ? t.decouper(e.date, 16).slice(0, 2) : [];
    const c3 = e.nature ? t.decouper(e.nature, 62).slice(0, 3) : [];
    const rH = Math.max(18, 6 + Math.max(1, c1.length, c2.length, c3.length) * 11);
    t.rect(M, y - rH, evW[0]!, rH, "1 1 1", BORD, 0.65);
    c1.forEach((l, li) => t.texte(M + 6, y - 12 - li * 11, l, 8.5, "normal", NOIR));
    t.rect(M + evW[0]!, y - rH, evW[1]!, rH, "1 1 1", BORD, 0.65);
    c2.forEach((l, li) => t.texte(M + evW[0]! + 6, y - 12 - li * 11, l, 8.5, "normal", NOIR));
    t.rect(M + evW[0]! + evW[1]!, y - rH, evW[2]!, rH, "1 1 1", BORD, 0.65);
    c3.forEach((l, li) => t.texte(M + evW[0]! + evW[1]! + 6, y - 12 - li * 11, l, 8.5, "normal", NOIR));
    y -= rH;
  }

  y -= 16;
  t.rect(M, y - 28, CW, 28, NAVY);
  t.texteCentre(M, CW, y - 18, pe.nomProduit || pe.nomProjet || "NOM DU PRODUIT", 13, "gras", "1 1 1");
  y -= 40;

  // Galerie photos du produit (alimente aussi la FDP)
  const photosJpg = pe.photos
    .map((p, idx) => {
      const dec = decoderImageDataUrl(p.dataUrl);
      if (!dec || dec.ext !== "jpg") return null;
      return {
        nom: t.image(`ImPeProd${idx + 1}`, dec),
        width: dec.width,
        height: dec.height,
        legende: p.legende || p.nom,
        principale: p.principale,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (photosJpg.length > 0) {
    const parLigne = Math.min(3, photosJpg.length);
    const gap = 10;
    const slotW = (CW - (parLigne - 1) * gap) / parLigne;
    const slotH = parLigne === 1 ? 150 : 120;

    for (let i = 0; i < photosJpg.length; i += parLigne) {
      const lot = photosJpg.slice(i, i + parLigne);
      assurerEspace(slotH + 26);
      const largeurLot = lot.length * slotW + (lot.length - 1) * gap;
      const startX = M + (CW - largeurLot) / 2;

      lot.forEach((ph, li) => {
        const sx = startX + li * (slotW + gap);
        t.rect(sx, y - slotH, slotW, slotH, "1 1 1", "0.82 0.85 0.90", 0.5);
        const ratio = ph.width / Math.max(1, ph.height);
        let drawW = slotW - 8;
        let drawH = drawW / ratio;
        if (drawH > slotH - 8) {
          drawH = slotH - 8;
          drawW = drawH * ratio;
        }
        const px = sx + (slotW - drawW) / 2;
        const py = y - slotH + (slotH - drawH) / 2;
        t.cmd(`q ${drawW.toFixed(1)} 0 0 ${drawH.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)} cm ${ph.nom} Do Q`);
        const leg = `${ph.principale ? "[Principale] " : ""}${ph.legende}`;
        t.texteCentre(sx, slotW, y - slotH - 11, leg, 7.5, "italique", GRIS);
      });
      y -= slotH + 24;
    }
  }

  // Tableau fiche produit
  const metaRows: [string, string][] = [
    ["Fabricant", pe.fabricant || "—"],
    ["Références", pe.referencesProduit || "—"],
    ["Version testée", pe.versionTestee || "—"],
    ["Date des essais", pe.dateEssais || "jj / mm / aaaa"],
    ["Testeurs", pe.testeurs || "—"],
    ["Numéro de rapport", pe.numeroDocument || "—"],
  ];
  const mCol1 = 135;
  const mCol2 = CW - mCol1;
  for (const [k, v] of metaRows) {
    const valLines = t.decouper(v, 64).slice(0, 3);
    const rH = Math.max(20, 8 + valLines.length * 11);
    assurerEspace(rH + 4);
    t.rect(M, y - rH, mCol1, rH, FOND_TBL, BORD, 0.65);
    t.texte(M + 6, y - 13, k, 9, "gras", NOIR);
    t.rect(M + mCol1, y - rH, mCol2, rH, "1 1 1", BORD, 0.65);
    valLines.forEach((l, li) => t.texte(M + mCol1 + 6, y - 13 - li * 11, l, 9, "normal", GRIS));
    y -= rH;
  }

  // --- PAGE 3 : SOMMAIRE (réservé) ---
  nouvellePage();
  const tocPageIdx = t.pageCouranteIndex();
  const tocEntries: { titre: string; page: number }[] = [];

  // --- PAGES 4+ : SECTIONS 1 À 10 ---
  nouvellePage();

  const ecrireH1 = (num: number, titre: string) => {
    assurerEspace(40);
    y -= 6;
    const label = `${num} - ${titre}`;
    tocEntries.push({ titre: label, page: t.pageCouranteIndex() + 1 });
    t.texte(M, y, label, 12, "gras", NAVY);
    y -= 18;
  };

  const ecrireH2 = (titre: string) => {
    assurerEspace(26);
    y -= 3;
    t.texte(M, y, titre, 10, "gras", NOIR);
    y -= 14;
  };

  const ecrirePara = (txt: string, indent = 0, maxCars = 90) => {
    const lignes = t.decouper(txt || "—", maxCars);
    for (const l of lignes) {
      assurerEspace(15);
      t.texte(M + indent, y, l, 9.5, "normal", GRIS);
      y -= 13;
    }
    y -= 4;
  };

  // 1 - Destinataires
  ecrireH1(1, "Destinataires");
  ecrireH2("Diffusion externe :");
  if (pe.destinatairesExternes.length > 0) {
    pe.destinatairesExternes.forEach((d) => ecrirePara(`• ${d}`, 10, 84));
  } else {
    ecrirePara("—", 10);
  }
  ecrireH2("Diffusion interne :");
  if (pe.destinatairesInternes.length > 0) {
    pe.destinatairesInternes.forEach((d) => ecrirePara(`• ${d}`, 10, 84));
  } else {
    ecrirePara("—", 10);
  }

  // 2 - Références
  ecrireH1(2, "Références");
  if (pe.referencesDoc.length > 0) {
    pe.referencesDoc.forEach((r, idx) => ecrirePara(`[${idx + 1}] ${r}`, 6, 86));
  } else {
    ecrirePara("—");
  }

  // 3 - Abréviations
  ecrireH1(3, "Abréviations");
  const abW1 = 120;
  const abW2 = CW - abW1;
  assurerEspace(40);
  t.rect(M, y - 18, abW1, 18, NAVY, BORD, 0.7);
  t.texte(M + 6, y - 12.5, "Sigle", 9, "gras", "1 1 1");
  t.rect(M + abW1, y - 18, abW2, 18, NAVY, BORD, 0.7);
  t.texte(M + abW1 + 6, y - 12.5, "Signification", 9, "gras", "1 1 1");
  y -= 18;
  const abRows = [...pe.abreviations];
  while (abRows.length < 3) abRows.push({ sigle: "", signification: "" });
  for (const a of abRows) {
    const c1 = t.decouper(a.sigle || " ", 20).slice(0, 2);
    const c2 = t.decouper(a.signification || " ", 66).slice(0, 3);
    const rH = Math.max(18, 8 + Math.max(1, c1.length, c2.length) * 11);
    assurerEspace(rH + 4);
    t.rect(M, y - rH, abW1, rH, "1 1 1", BORD, 0.65);
    t.rect(M + abW1, y - rH, abW2, rH, "1 1 1", BORD, 0.65);
    if (a.sigle) c1.forEach((l, li) => t.texte(M + 6, y - 12 - li * 11, l, 8.5, "gras", NOIR));
    if (a.signification) c2.forEach((l, li) => t.texte(M + abW1 + 6, y - 12 - li * 11, l, 8.5, "normal", GRIS));
    y -= rH;
  }
  y -= 10;

  // 4 - Contexte général
  ecrireH1(4, "Contexte général");
  ecrirePara(pe.contexteGeneral);

  // 5 - Description du matériel
  ecrireH1(5, "Description du matériel");
  ecrirePara(pe.descriptionMateriel);

  // 6 - Programme détaillé des essais
  ecrireH1(6, "Programme détaillé des essais");
  if (pe.objectifGeneral) {
    ecrirePara(`Objectif : ${pe.objectifGeneral}`);
  }
  if (pe.configurations.length > 0) {
    ecrireH2("Configurations");
    const cw = [110, 175, CW - 285];
    assurerEspace(36);
    ["N° de configuration", "Produit", "Nom"].forEach((hdr, ci) => {
      const px = M + cw.slice(0, ci).reduce((a, b) => a + b, 0);
      t.rect(px, y - 18, cw[ci]!, 18, NAVY, BORD, 0.7);
      t.texte(px + 5, y - 12, hdr, 8.5, "gras", "1 1 1");
    });
    y -= 18;
    for (const cf of pe.configurations) {
      const cols = [
        t.decouper(cf.numero, 18).slice(0, 2),
        t.decouper(cf.produit, 30).slice(0, 2),
        t.decouper(cf.nom, 38).slice(0, 2),
      ];
      const rH = Math.max(18, 6 + Math.max(1, ...cols.map((x) => x.length)) * 11);
      assurerEspace(rH + 4);
      cols.forEach((lc, ci) => {
        const px = M + cw.slice(0, ci).reduce((a, b) => a + b, 0);
        t.rect(px, y - rH, cw[ci]!, rH, "1 1 1", BORD, 0.65);
        lc.forEach((l, li) => t.texte(px + 5, y - 12 - li * 11, l, 8.5, "normal", GRIS));
      });
      y -= rH;
    }
    y -= 10;
  }

  // Tableau des 4 catégories (Item | Critères / Essais | Configuration | Mesures | Matériel)
  const pCols = [74, 165, 88, 92, CW - 419];
  const dessinerEnteteProg = () => {
    assurerEspace(40);
    ["Item", "Critères / Essais", "Configuration", "Mesures / relevés", "Matériel nécessaire"].forEach((hdr, ci) => {
      const px = M + pCols.slice(0, ci).reduce((a, b) => a + b, 0);
      t.rect(px, y - 20, pCols[ci]!, 20, NAVY, BORD, 0.7);
      t.texte(px + 4, y - 13, hdr, 8, "gras", "1 1 1");
    });
    y -= 20;
  };

  dessinerEnteteProg();
  for (const g of pe.criteresParCategorie) {
    const lignes =
      g.criteres.length > 0
        ? g.criteres
        : [{ intitule: "Aucun critère défini", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" }];

    lignes.forEach((cr, idx) => {
      const txtCrit = cr.methodologie ? `${cr.intitule} (${cr.methodologie})` : cr.intitule;
      const cols = [
        idx === 0 ? [g.libelle] : [""],
        t.decouper(txtCrit, 31).slice(0, 5),
        t.decouper(cr.configuration || " ", 15).slice(0, 4),
        t.decouper(cr.mesures || " ", 16).slice(0, 4),
        t.decouper(cr.materielNecessaire || " ", 15).slice(0, 4),
      ];
      const rH = Math.max(20, 8 + Math.max(1, ...cols.map((x) => x.length)) * 10.5);
      if (y - rH < BOT_Y) {
        nouvellePage();
        dessinerEnteteProg();
      }
      cols.forEach((lc, ci) => {
        const px = M + pCols.slice(0, ci).reduce((a, b) => a + b, 0);
        t.rect(px, y - rH, pCols[ci]!, rH, ci === 0 ? FOND_TBL : "1 1 1", BORD, 0.65);
        lc.forEach((l, li) =>
          t.texte(px + 4, y - 12 - li * 10.5, l, 8, ci === 0 ? "gras" : "normal", ci === 0 ? NOIR : GRIS),
        );
      });
      y -= rH;
    });
  }
  y -= 10;

  for (const g of pe.criteresParCategorie) {
    ecrireH2(`${g.titrePe} :`);
    ecrirePara(g.description);
  }

  // 7 à 10
  ecrireH1(7, "Objectifs calendaires");
  ecrirePara(pe.objectifsCalendaires);

  ecrireH1(8, "Contraintes chronologiques des essais");
  ecrirePara(pe.contraintesChronologiques);

  ecrireH1(9, "Convention de preuve entre les 2 parties");
  ecrirePara(pe.conventionPreuve);

  ecrireH1(10, "Annexes");
  ecrirePara(pe.annexesTexte);

  // Remplissage du sommaire page 3
  let tocY = TOP_Y;
  t.texteSurPage(tocPageIdx, M, tocY, "Table des matières", 14, "gras", NAVY);
  tocY -= 28;
  for (const ent of tocEntries) {
    if (tocY < BOT_Y + 12) break;
    const label = t.decouper(ent.titre, 72)[0] ?? ent.titre;
    const pTxt = String(ent.page);
    const pw = t.largeur(pTxt, 10);
    t.texteSurPage(tocPageIdx, M, tocY, label, 10, "gras", GRIS);
    t.texteSurPage(tocPageIdx, M + CW - pw, tocY, pTxt, 10, "gras", GRIS);
    tocY -= 19;
  }
}
