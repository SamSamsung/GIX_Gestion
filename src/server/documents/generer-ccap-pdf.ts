import "server-only";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import type { BlocCCAP, DonneesDocumentCCAP, SegmentCCAP } from "@/lib/documents/types";
import { chargerImageConfig } from "./assets";
import type { StylePdfMulti, ToilePdfMulti } from "./generer-pe-pdf";

/** Marges du modèle : 1 cm en haut, 1,5 cm à gauche et à droite ; le pied de page occupe le bas. */
export const MARGES_CCAP_PDF = { gauche: 42.5, droite: 42.5, haut: 34, bas: 58 };

export function hexVersRgbCcap(hex: string): string {
  const m = hex.replace("#", "").match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return "0 0 0";
  return [m[1], m[2], m[3]].map((x) => (parseInt(x!, 16) / 255).toFixed(3)).join(" ");
}

// Largeurs exactes des polices standard Helvetica / Helvetica-Bold (millièmes d'em, caractères 32 à 126),
// pour justifier le texte comme dans le modèle.
const HELV =
  "278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584"
    .split(",")
    .map(Number);
const HELV_GRAS =
  "278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584"
    .split(",")
    .map(Number);
const SPECIAUX: Record<string, [number, number]> = {
  "’": [222, 278], "‘": [222, 278], "«": [556, 556], "»": [556, 556], "“": [333, 500], "”": [333, 500],
  "–": [556, 556], "—": [1000, 1000], "€": [556, 556], "…": [1000, 1000], "°": [400, 400], "•": [350, 350],
  "œ": [944, 944], "Œ": [1000, 1000], "æ": [889, 889], "\u00a0": [278, 278], "\u202f": [278, 278],
};

/** Largeur d'un texte en Helvetica (gras ou non) ; les lettres accentuées prennent la largeur de leur lettre de base. */
export function largeurHelvetica(s: string, taille: number, gras = false): number {
  let w = 0;
  for (const ch of s) {
    const sp = SPECIAUX[ch];
    if (sp) {
      w += gras ? sp[1] : sp[0];
      continue;
    }
    const base = ch.normalize("NFD").charAt(0);
    const code = base.charCodeAt(0);
    w += code >= 32 && code <= 126 ? (gras ? HELV_GRAS : HELV)[code - 32]! : 556;
  }
  return (w / 1000) * taille;
}

interface Mot {
  t: string;
  style: StylePdfMulti;
  manquant: boolean;
  /** Espace avant le mot (faux pour la suite d'un mot coupé entre deux segments). */
  espace: boolean;
}

/**
 * Dessine le CCAP (couverture, sommaire avec numéros de page, 24 articles) sur la toile multi-pages.
 * Le pied de page (« Marché n° … » et « p / N ») est ajouté par `genererPdf` une fois toutes les pages connues.
 */
export function dessinerCcapPdf(t: ToilePdfMulti, ccap: DonneesDocumentCCAP): void {
  const c = CONFIG_ORGANISATION.ccap;
  const bleu = hexVersRgbCcap(c.couleurs.bleu);
  const jaune = hexVersRgbCcap(c.couleurs.aCompleter);
  const NOIR = "0 0 0";
  const { gauche: G, droite: D, haut, bas } = MARGES_CCAP_PDF;
  const L = t.W - G - D;
  const TAILLE = 9.5;
  const INTERLIGNE = 12.6;
  let y = t.H - haut;

  const assurer = (h: number) => {
    if (y - h < bas) {
      t.nouvellePage();
      y = t.H - haut;
    }
  };
  const largeurMot = (m: Mot, taille: number) => largeurHelvetica(m.t, taille, m.style === "gras");

  /** Découpe des segments en mots stylés. */
  const mots = (segments: SegmentCCAP[], styleBase: StylePdfMulti = "normal"): Mot[] => {
    const res: Mot[] = [];
    let espaceEnAttente = false;
    for (const s of segments) {
      const style: StylePdfMulti = s.gras ? "gras" : s.italique ? "italique" : styleBase;
      for (const part of s.t.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          espaceEnAttente = true;
          continue;
        }
        res.push({ t: part, style, manquant: Boolean(s.manquant), espace: res.length > 0 && espaceEnAttente });
        espaceEnAttente = false;
      }
    }
    return res;
  };

  /** Paragraphe riche, justifié sauf la dernière ligne. Renvoie la hauteur consommée. */
  const paragraphe = (
    segments: SegmentCCAP[],
    opts: { x?: number; largeur?: number; taille?: number; justifier?: boolean; styleBase?: StylePdfMulti; couleur?: string; avant?: number; apres?: number } = {},
  ) => {
    const x0 = opts.x ?? G;
    const larg = opts.largeur ?? L;
    const taille = opts.taille ?? TAILLE;
    const inter = taille * 1.33;
    const couleur = opts.couleur ?? NOIR;
    const liste = mots(segments, opts.styleBase);
    const espace = largeurHelvetica(" ", taille);
    const lignes: Mot[][] = [];
    let courante: Mot[] = [];
    let w = 0;
    for (const m of liste) {
      const lm = largeurMot(m, taille) + (courante.length > 0 && m.espace ? espace : 0);
      if (courante.length > 0 && w + lm > larg) {
        lignes.push(courante);
        courante = [{ ...m, espace: false }];
        w = largeurMot(m, taille);
      } else {
        courante.push(courante.length === 0 ? { ...m, espace: false } : m);
        w += lm;
      }
    }
    if (courante.length > 0 || lignes.length === 0) lignes.push(courante);

    y -= opts.avant ?? 0;
    lignes.forEach((ligne, li) => {
      assurer(inter);
      const base = y - taille;
      const naturel = ligne.reduce((acc, m) => acc + largeurMot(m, taille) + (m.espace ? espace : 0), 0);
      const nbEspaces = ligne.filter((m) => m.espace).length;
      const derniere = li === lignes.length - 1;
      const extra = opts.justifier !== false && !derniere && nbEspaces > 0 ? Math.max(0, (larg - naturel) / nbEspaces) : 0;
      let x = x0;
      for (const m of ligne) {
        if (m.espace) x += espace + extra;
        const lw = largeurMot(m, taille);
        if (m.manquant) t.rect(x - 0.5, base - 2.2, lw + 1, taille + 2.6, jaune);
        t.texte(x, base, m.t, taille, m.style, couleur);
        x += lw;
      }
      y -= inter;
    });
    y -= opts.apres ?? 4;
  };

  const bloc = (b: BlocCCAP) => {
    switch (b.type) {
      case "p":
        paragraphe(b.segments, { x: b.retrait ? G + 28 : G, largeur: b.retrait ? L - 28 : L, styleBase: b.italique ? "italique" : "normal", justifier: !b.retrait, apres: b.retrait ? 1 : 4 });
        return;
      case "puces":
      case "numeros":
        b.items.forEach((it, i) => {
          assurer(INTERLIGNE);
          const puce = b.type === "puces" ? "•" : `${i + 1}.`;
          t.texte(G + 22, y - TAILLE, puce, TAILLE, "normal", NOIR);
          paragraphe(it, { x: G + 36, largeur: L - 36, apres: 1.5 });
        });
        y -= 3;
        return;
      case "tableau": {
        const largeurs = b.largeurs.map((l) => l * L);
        const ligneH = 15;
        const dessinerLigne = (cells: string[], gras: boolean) => {
          const lignesTexte = cells.map((cv, ci) => t.decouper(cv, Math.max(4, Math.floor((largeurs[ci]! - 8) / (TAILLE * 0.5)))));
          const h = Math.max(ligneH, Math.max(...lignesTexte.map((l) => l.length)) * INTERLIGNE + 4);
          assurer(h);
          let x = G;
          cells.forEach((_, ci) => {
            t.rect(x, y - h, largeurs[ci]!, h, "1 1 1", NOIR, 0.5);
            lignesTexte[ci]!.forEach((lt, li) => {
              const droite = b.alignDroite?.includes(ci);
              const lx = droite ? x + largeurs[ci]! - 4 - largeurHelvetica(lt, TAILLE, gras) : x + 4;
              t.texte(lx, y - 11 - li * INTERLIGNE, lt, TAILLE, gras ? "gras" : "normal", NOIR);
            });
            x += largeurs[ci]!;
          });
          y -= h;
        };
        y -= 2;
        if (b.entetes) dessinerLigne(b.entetes, true);
        b.lignes.forEach((l, li) => dessinerLigne(l, Boolean(b.derniereLigneGras) && li === b.lignes.length - 1));
        y -= 8;
        return;
      }
      case "cases":
        (["non", "oui"] as const).forEach((choix) => {
          assurer(INTERLIGNE);
          const bx = G + 28;
          const by = y - TAILLE - 1;
          t.rect(bx, by, 8, 8, "1 1 1", NOIR, 0.6);
          if (b.valeur === choix) {
            t.cmd(`q 0 0 0 RG 0.9 w ${bx + 1.5} ${by + 1.5} m ${bx + 6.5} ${by + 6.5} l ${bx + 1.5} ${by + 6.5} m ${bx + 6.5} ${by + 1.5} l S Q`);
          }
          t.texte(bx + 13, y - TAILLE, choix.toUpperCase(), TAILLE, "normal", NOIR);
          y -= INTERLIGNE;
        });
        y -= 3;
        return;
    }
  };

  // ---------------- Page 1 : couverture ----------------
  const logo = chargerImageConfig(c.logoPdf);
  if (logo && logo.ext === "jpg") {
    const ref = t.image("ImCcapLogo", logo);
    const h = 72;
    const w = (logo.width / Math.max(1, logo.height)) * h;
    t.cmd(`q ${w.toFixed(1)} 0 0 ${h} ${G} ${(y - h).toFixed(1)} cm ${ref} Do Q`);
  }
  const droite = (s: string, py: number, taille: number, style: StylePdfMulti, rgb: string) =>
    t.texte(t.W - D - largeurHelvetica(s, taille, style === "gras"), py, s, taille, style, rgb);
  droite(c.entete.organisme, y - 10, 9, "gras", hexVersRgbCcap(c.couleurs.organisme));
  c.entete.lignes.forEach((l, i) => droite(l, y - 32 - i * 10, 8, "normal", NOIR));
  y -= 150;
  t.decouper(ccap.titreProjet, 46).forEach((l) => {
    t.texteCentre(G, L, y, l, 17, "gras", NOIR);
    y -= 22;
  });
  y -= 22;
  const bandeauH = 30 + c.titreCouverture.length * 20;
  t.rect(G, y - bandeauH, L, bandeauH, bleu);
  c.titreCouverture.forEach((l, i) => t.texteCentre(G, L, y - 28 - i * 20, l, 15, "gras", "1 1 1"));
  y -= bandeauH + 34;
  const procLignes = t.decouper(ccap.procedurePassation, 70);
  const couvH = 20 + (1 + procLignes.length) * 11;
  t.rect(G, y - couvH, 135, couvH, bleu);
  t.texte(G + 127 - largeurHelvetica("Marché n°", 8.5), y - 15, "Marché n°", 8.5, "normal", "1 1 1");
  t.texte(G + 127 - largeurHelvetica("Procédure de passation", 8.5), y - 26, "Procédure de passation", 8.5, "normal", "1 1 1");
  t.texte(G + 145, y - 15, ccap.numeroMarche, 8.5, "gras", bleu);
  procLignes.forEach((l, i) => t.texte(G + 145, y - 26 - i * 11, l, 8.5, "normal", hexVersRgbCcap(c.couleurs.procedure)));
  y -= couvH + 36;
  const n = ccap.annexes.length;
  t.texte(G, y, `Le présent CCAP comporte les ${n} annexe${n > 1 ? "s" : ""} suivante${n > 1 ? "s" : ""} :`, TAILLE, "normal", NOIR);
  y -= 12;
  const annexes = [...ccap.annexes];
  while (annexes.length < 5) annexes.push({ intitule: "", libelle: [] });
  const ax = G + 20;
  const aw = L - 40;
  annexes.forEach((a) => {
    const h = 15;
    t.rect(ax, y - h, 70, h, "1 1 1", NOIR, 0.6);
    t.rect(ax + 70, y - h, aw - 70, h, "1 1 1", NOIR, 0.6);
    t.texte(ax + 4, y - 11, a.intitule, TAILLE, "normal", NOIR);
    const yAvant = y;
    paragraphe(a.libelle, { x: ax + 74, largeur: aw - 80, justifier: false, apres: 0, avant: 1.5 });
    y = yAvant - h;
  });

  // ---------------- Page 2 : sommaire (rempli à la fin, numéros de page connus) ----------------
  t.nouvellePage();
  const pageSommaire = t.pageCouranteIndex();

  // ---------------- Articles ----------------
  t.nouvellePage();
  y = t.H - haut;
  const pagesArticles: number[] = [];
  ccap.articles.forEach((a, i) => {
    assurer(110);
    if (i > 0) y -= 8;
    pagesArticles.push(t.pageCouranteIndex());
    const titreLignes = t.decouper(a.titre, 50);
    titreLignes.forEach((l, li) => {
      if (li === 0) t.texte(G, y - 13, `ARTICLE ${a.numero}.`, 13, "gras", bleu);
      t.texte(G + 94, y - 13, l, 13, "gras", bleu);
      y -= 16;
    });
    y -= 8;
    a.blocs.forEach(bloc);
    a.sousArticles.forEach((s) => {
      assurer(80);
      y -= 4;
      t.texte(G + 34, y - 11.5, `${s.numero} - ${s.titre}`, 11.5, "normal", NOIR);
      y -= 20;
      s.blocs.forEach(bloc);
    });
  });

  // Sommaire avec numéros de page et points de conduite
  let ys = t.H - haut - 16;
  t.texteSurPage(pageSommaire, G, ys, "SOMMAIRE", 15, "gras", NOIR);
  ys -= 34;
  const xNum = t.W - D;
  ccap.articles.forEach((a, i) => {
    const label = `ARTICLE ${a.numero}.`;
    const titre = a.titre;
    const num = String((pagesArticles[i] ?? 0) + 1);
    t.texteSurPage(pageSommaire, G, ys, label, TAILLE, "normal", NOIR);
    t.texteSurPage(pageSommaire, G + 62, ys, titre, TAILLE, "normal", NOIR);
    const debutPoints = G + 62 + largeurHelvetica(titre, TAILLE) + 4;
    const finPoints = xNum - largeurHelvetica(num, TAILLE) - 4;
    const pt = largeurHelvetica(".", TAILLE);
    const nbPoints = Math.max(0, Math.floor((finPoints - debutPoints) / pt));
    t.texteSurPage(pageSommaire, debutPoints, ys, ".".repeat(nbPoints), TAILLE, "normal", NOIR);
    t.texteSurPage(pageSommaire, xNum - largeurHelvetica(num, TAILLE), ys, num, TAILLE, "normal", NOIR);
    ys -= 17;
  });
}
