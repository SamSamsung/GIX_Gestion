import "server-only";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import { LIMITES_FDP, tronquerListe, tronquerTexte } from "@/lib/documents/fdp-mise-en-page";
import { LIBELLE_STATUT_FDP } from "@/lib/documents/fiche-produit";
import type { DonneesDocumentFDP } from "@/lib/documents/types";
import { chargerImageConfig, decoderImageDataUrl, type ImageChargee } from "./assets";

type Style = "normal" | "gras" | "italique";

/** Primitives de dessin fournies par le générateur PDF principal. */
export interface ToilePdf {
  texte: (x: number, y: number, s: string, taille: number, style: Style, rgb: string) => void;
  rect: (x: number, y: number, w: number, h: number, fill: string, stroke?: string, strokeWidth?: number) => void;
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
 * Dessine la Fiche Descriptive Produit sur une page A4 (595 × 842 pt), structurée en cadres
 * colorés fidèles au modèle officiel (couleurs et icônes issues de CONFIG_ORGANISATION.fdp).
 */
export function dessinerFdpPdf(t: ToilePdf, fdp: DonneesDocumentFDP, H: number): void {
  const cfg = CONFIG_ORGANISATION.fdp;
  const c = cfg.couleurs;
  const aides = cfg.aidesRedaction;
  const NAVY = hexVersRgb(c.bandeau);
  const BORD = hexVersRgb(c.bordure);
  const NOIR = "0 0 0";
  const GRIS_AIDE = "0.70 0.70 0.70";
  const X0 = 28;
  const LARGEUR = 539;
  const ESP = 6;
  const Y = (haut: number) => H - haut;

  const icones = new Map<string, string>();
  const icone = (cle: keyof typeof cfg.icones, x: number, haut: number) => {
    let nom = icones.get(cle);
    if (!nom) {
      const img = chargerImageConfig(cfg.icones[cle].pdf);
      if (!img || img.ext !== "jpg") return 0;
      nom = t.image(`ImFdp_${cle.replace(/[^A-Za-z]/g, "")}`, img);
      icones.set(cle, nom);
    }
    t.cmd(`q 10 0 0 10 ${x.toFixed(1)} ${(Y(haut) - 10).toFixed(1)} cm ${nom} Do Q`);
    return 13;
  };

  /** Cadre avec titre (+ icône) ; renvoie la position de la première ligne de contenu. */
  const cadre = (
    x: number,
    haut: number,
    w: number,
    h: number,
    titre: string,
    opts: { fond?: string; bord?: string; couleurTitre?: string; cleIcone?: keyof typeof cfg.icones } = {},
  ) => {
    t.rect(x, Y(haut + h), w, h, hexVersRgb(opts.fond ?? "#ffffff"), opts.bord ?? BORD, 0.6);
    const dx = opts.cleIcone ? icone(opts.cleIcone, x + 4, haut + 3) : 0;
    const lignesTitre = t.decouper(titre, Math.floor((w - 10 - dx) / 4.3));
    lignesTitre.forEach((l, i) => t.texte(x + 4 + dx, Y(haut + 10.5 + i * 9.5), l, 8, "gras", opts.couleurTitre ?? NAVY));
    return haut + 12 + lignesTitre.length * 9.5;
  };

  /** Lignes de texte enveloppées dans une zone ; renvoie la hauteur consommée. */
  const lignesZone = (
    x: number,
    haut: number,
    w: number,
    hautMax: number,
    contenus: string[],
    style: Style = "normal",
    rgb = NOIR,
    taille = 7.5,
  ) => {
    let yy = haut;
    const maxCars = Math.max(10, Math.floor((w - 8) / (taille * 0.5)));
    for (const brut of contenus) {
      for (const l of t.decouper(brut, maxCars)) {
        if (yy + taille + 2 > hautMax) return;
        t.texte(x + 4, Y(yy + taille), l, taille, style, rgb);
        yy += taille + 2.2;
      }
    }
  };

  const liste = (x: number, haut: number, w: number, hautMax: number, elements: string[], max: number, aide: string) => {
    const l = tronquerListe(elements, max);
    if (l.length === 0) lignesZone(x, haut, w, hautMax, [aide], "italique", GRIS_AIDE);
    else lignesZone(x, haut, w, hautMax, l.map((e) => `- ${e}`));
  };

  const texteOuAide = (x: number, haut: number, w: number, hautMax: number, valeur: string, max: number, aide: string) => {
    if (valeur.trim()) lignesZone(x, haut, w, hautMax, tronquerTexte(valeur, max).split("\n"));
    else lignesZone(x, haut, w, hautMax, [aide], "italique", GRIS_AIDE);
  };

  const champ = (x: number, haut: number, w: number, libelle: string, valeur: string) => {
    const lib = `${libelle} : `;
    t.texte(x + 4, Y(haut + 7.5), lib, 7.5, "gras", NOIR);
    const lw = t.largeur(lib, 7.5);
    const v = t.decouper(valeur, Math.max(6, Math.floor((w - 10 - lw) / 3.8)))[0] ?? "";
    if (v) t.texte(x + 4 + lw, Y(haut + 7.5), v, 7.5, "normal", NOIR);
  };

  // --- En-tête : titre + identification + photo ---
  const wGauche = 410;
  const xPhoto = X0 + wGauche + ESP;
  const wPhoto = LARGEUR - wGauche - ESP;
  t.rect(X0, Y(28 + 24), wGauche, 24, NAVY);
  const titreW = t.largeur(cfg.titre, 15);
  t.texte(X0 + (wGauche - titreW) / 2, Y(28 + 17), cfg.titre, 15, "gras", "1 1 1");

  t.rect(xPhoto, Y(28 + 106), wPhoto, 106, "1 1 1", NOIR, 0.6);
  const photo = decoderImageDataUrl(fdp.photoDataUrl);
  if (photo && photo.ext === "jpg") {
    const nom = t.image("ImFdpPhoto", photo);
    const ratio = photo.width / Math.max(1, photo.height);
    let dw = wPhoto - 8;
    let dh = dw / ratio;
    if (dh > 98) {
      dh = 98;
      dw = dh * ratio;
    }
    t.cmd(
      `q ${dw.toFixed(1)} 0 0 ${dh.toFixed(1)} ${(xPhoto + (wPhoto - dw) / 2).toFixed(1)} ${(Y(28 + 53) - dh / 2).toFixed(1)} cm ${nom} Do Q`,
    );
  } else {
    ["PHOTO", "DU", "PRODUIT"].forEach((l, i) => {
      const lw = t.largeur(l, 8.5);
      t.texte(xPhoto + (wPhoto - lw) / 2, Y(28 + 44 + i * 11), l, 8.5, "normal", GRIS_AIDE);
    });
  }

  const hautId = 54;
  t.rect(X0, Y(hautId + 80), wGauche, 80, hexVersRgb(c.identification));
  t.texte(X0 + 4, Y(hautId + 10), "1. IDENTIFICATION", 8, "gras", NAVY);
  const idf = fdp.identification;
  const colsA = [128, 100, 82, 100];
  const xs = colsA.map((_, i) => X0 + colsA.slice(0, i).reduce((a, b) => a + b, 0));
  const ligneA = hautId + 14;
  const ligneB = hautId + 47;
  const celluleId = (x: number, haut: number, w: number, h: number, libelle: string, valeur: string) => {
    t.rect(x, Y(haut + h), w, h, hexVersRgb(c.identification), BORD, 0.5);
    t.texte(x + 4, Y(haut + 9), `${libelle} :`, 7.5, "gras", NOIR);
    t.decouper(valeur, Math.floor((w - 8) / 3.8))
      .slice(0, 2)
      .forEach((l, i) => t.texte(x + 4, Y(haut + 19 + i * 8.5), l, 7.5, "normal", NOIR));
  };
  celluleId(xs[0]!, ligneA, colsA[0]!, 33, "Nom du matériel", idf.nomMateriel);
  celluleId(xs[1]!, ligneA, colsA[1]!, 33, "Référence", idf.reference);
  celluleId(xs[2]!, ligneA, colsA[2]!, 33, "Version", idf.version);
  celluleId(xs[0]!, ligneB, colsA[0]! + colsA[1]!, 33, "Catégorie", idf.categorie);
  celluleId(xs[2]!, ligneB, colsA[2]!, 33, "N° de rapport", idf.numeroRapport);
  // Statut + pastille colorée
  const st = cfg.statuts[fdp.statut];
  t.rect(xs[3]!, Y(ligneA + 66), colsA[3]!, 66, hexVersRgb(c.identification), BORD, 0.5);
  const stW = t.largeur("STATUT", 8);
  t.texte(xs[3]! + (colsA[3]! - stW) / 2, Y(ligneA + 12), "STATUT", 8, "gras", NAVY);
  const cx = xs[3]! + colsA[3]! / 2;
  const cy = Y(ligneA + 30);
  const r = 8;
  const k = 0.5523 * r;
  t.cmd(
    `${hexVersRgb(st.couleur)} rg ${(cx + r).toFixed(1)} ${cy.toFixed(1)} m ${(cx + r).toFixed(1)} ${(cy + k).toFixed(1)} ${(cx + k).toFixed(1)} ${(cy + r).toFixed(1)} ${cx.toFixed(1)} ${(cy + r).toFixed(1)} c ${(cx - k).toFixed(1)} ${(cy + r).toFixed(1)} ${(cx - r).toFixed(1)} ${(cy + k).toFixed(1)} ${(cx - r).toFixed(1)} ${cy.toFixed(1)} c ${(cx - r).toFixed(1)} ${(cy - k).toFixed(1)} ${(cx - k).toFixed(1)} ${(cy - r).toFixed(1)} ${cx.toFixed(1)} ${(cy - r).toFixed(1)} c ${(cx + k).toFixed(1)} ${(cy - r).toFixed(1)} ${(cx + r).toFixed(1)} ${(cy - k).toFixed(1)} ${(cx + r).toFixed(1)} ${cy.toFixed(1)} c f`,
  );
  t.decouper(LIBELLE_STATUT_FDP[fdp.statut], 18)
    .slice(0, 2)
    .forEach((l, i) => {
      const lw = t.largeur(l, 7.5);
      t.texte(cx - lw / 2, Y(ligneA + 50 + i * 8.5), l, 7.5, "gras", hexVersRgb(st.couleur));
    });

  // --- Ligne 2 : Fabricant / Point de contact / Domaines ---
  const h2 = 140;
  const w3 = (LARGEUR - 2 * ESP) / 3;
  const hL2 = 92;
  let yy = cadre(X0, h2, w3, hL2, "2. FABRICANT", { cleIcone: "fabricant" });
  [
    ["Nom", fdp.fabricant.nom],
    ["Pays", fdp.fabricant.pays],
    ["Site internet", fdp.fabricant.site],
    ["Garantie", fdp.fabricant.garantie],
    ["Support technique", fdp.fabricant.support],
  ].forEach(([l, v], i) => champ(X0, yy + i * 11, w3, l!, v!));
  const xC = X0 + w3 + ESP;
  yy = cadre(xC, h2, w3, hL2, "3. POINT DE CONTACT", { cleIcone: "contact" });
  [
    ["Distributeur", fdp.contact.distributeur],
    ["Site internet", fdp.contact.site],
    ["Nom", fdp.contact.nom],
    ["Fonction", fdp.contact.fonction],
    ["TPH", fdp.contact.telephone],
    ["E-mail", fdp.contact.email],
  ].forEach(([l, v], i) => champ(xC, yy + i * 11, w3, l!, v!));
  const xD = X0 + 2 * (w3 + ESP);
  yy = cadre(xD, h2, w3, hL2, "4. DOMAINES");
  lignesZone(xD, yy, w3, h2 + hL2 - 3, fdp.domaines.length > 0 ? tronquerListe(fdp.domaines, LIMITES_FDP.domaines).map((d) => `- ${d}`) : ["-"]);

  // --- Présentation ---
  const hP = h2 + hL2 + ESP;
  const hautP = 72;
  yy = cadre(X0, hP, LARGEUR, hautP, "5. PRESENTATION", { fond: c.presentation, bord: hexVersRgb(c.presentation), cleIcone: "presentation" });
  texteOuAide(X0, yy, LARGEUR, hP + hautP - 3, fdp.presentation, LIMITES_FDP.presentation, aides.presentation);

  // --- Centre : caractéristiques | évaluation + points forts / limites ---
  const hCentre = hP + hautP + ESP;
  const hautCentre = 336;
  const wCar = 178;
  yy = cadre(X0, hCentre, wCar, hautCentre, "6. CARACTÉRISTIQUES TECHNIQUES", { cleIcone: "caracteristiques" });
  liste(X0, yy, wCar, hCentre + hautCentre - 3, fdp.caracteristiques, LIMITES_FDP.caracteristiques, aides.caracteristiques);

  const xR = X0 + wCar + ESP;
  const wR = LARGEUR - wCar - ESP;
  const hautEval = 140;
  yy = cadre(xR, hCentre, wR, hautEval, "7. RÉSULTATS DE L’ÉVALUATION", { cleIcone: "resultats" });
  const colsE = [80, 90, wR - 170];
  const xE = [xR, xR + colsE[0]!, xR + colsE[0]! + colsE[1]!];
  const hdrH = 16;
  ["CRITÈRE", "ÉVALUATION", "COMMENTAIRE"].forEach((h, i) => {
    const lw = t.largeur(h, 7.5);
    t.texte(i === 0 ? xE[0]! + 4 : xE[i]! + (colsE[i]! - lw) / 2, Y(yy + 11), h, 7.5, "gras", NOIR);
  });
  t.cmd(`${BORD} RG 0.5 w ${xR.toFixed(1)} ${Y(yy + hdrH).toFixed(1)} m ${(xR + wR).toFixed(1)} ${Y(yy + hdrH).toFixed(1)} l S`);
  const rowH = (hCentre + hautEval - (yy + hdrH)) / 4;
  const etoile = (ecx: number, ecy: number, rayon: number, pleine: boolean, demi = false) => {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? rayon : rayon * 0.45;
      pts.push(`${(ecx + rr * Math.cos(ang)).toFixed(2)} ${(ecy - rr * Math.sin(ang)).toFixed(2)}`);
    }
    const chemin = `${pts[0]} m ${pts.slice(1).map((p) => `${p} l`).join(" ")} h`;
    if (pleine) t.cmd(`0.902 0.655 0 rg 0.6 0.45 0 RG 0.4 w ${chemin} B`);
    else if (demi) {
      t.cmd(`q ${(ecx - rayon).toFixed(2)} ${(ecy - rayon).toFixed(2)} ${rayon.toFixed(2)} ${(2 * rayon).toFixed(2)} re W n 0.902 0.655 0 rg ${chemin} f Q`);
      t.cmd(`0.6 0.45 0 RG 0.4 w ${chemin} S`);
    } else t.cmd(`0.6 0.45 0 RG 0.4 w ${chemin} S`);
  };
  const lignesEval = [
    ...fdp.evaluations.map((e) => ({ critere: e.critere, note: e.note, montant: null as string | null, commentaire: e.commentaire })),
    { critere: "PRIX", note: null, montant: fdp.prix.montant || "€", commentaire: fdp.prix.commentaire },
  ];
  lignesEval.forEach((e, i) => {
    const haut = yy + hdrH + i * rowH;
    if (i > 0) t.cmd(`${BORD} RG 0.5 w ${xR.toFixed(1)} ${Y(haut).toFixed(1)} m ${(xR + wR).toFixed(1)} ${Y(haut).toFixed(1)} l S`);
    const milieu = haut + rowH / 2;
    t.texte(xE[0]! + 4, Y(milieu + 2.5), e.critere, 7.5, "normal", NOIR);
    if (e.montant !== null) {
      const lw = t.largeur(e.montant, 8);
      t.texte(xE[1]! + (colsE[1]! - lw) / 2, Y(milieu + 3), e.montant, 8, "gras", NOIR);
    } else {
      for (let s = 0; s < 5; s++) {
        const n = e.note ?? 0;
        etoile(xE[1]! + 17 + s * 14, Y(milieu), 5.5, n >= s + 1, n > s && n < s + 1);
      }
    }
    const com = t.decouper(tronquerTexte(e.commentaire, LIMITES_FDP.commentaire), Math.floor((colsE[2]! - 8) / 3.5)).slice(0, 2);
    com.forEach((l, li) => t.texte(xE[2]! + 4, Y(milieu - (com.length - 1) * 4 + li * 8 + 2.5), l, 7, "normal", NOIR));
  });
  t.cmd(`${BORD} RG 0.5 w ${xE[1]!.toFixed(1)} ${Y(yy).toFixed(1)} m ${xE[1]!.toFixed(1)} ${Y(hCentre + hautEval).toFixed(1)} l S`);
  t.cmd(`${BORD} RG 0.5 w ${xE[2]!.toFixed(1)} ${Y(yy).toFixed(1)} m ${xE[2]!.toFixed(1)} ${Y(hCentre + hautEval).toFixed(1)} l S`);

  const hFL = hCentre + hautEval + ESP;
  const hautFL = hautCentre - hautEval - ESP;
  const wFL = (wR - ESP) / 2;
  yy = cadre(xR, hFL, wFL, hautFL, "8. POINTS FORTS", {
    fond: c.pointsForts,
    bord: hexVersRgb(c.pointsFortsTitre),
    couleurTitre: hexVersRgb(c.pointsFortsTitre),
    cleIcone: "pointsForts",
  });
  liste(xR, yy, wFL, hFL + hautFL - 3, fdp.pointsForts, LIMITES_FDP.pointsForts, aides.pointsForts);
  const xL = xR + wFL + ESP;
  yy = cadre(xL, hFL, wFL, hautFL, "9. LIMITES", {
    fond: c.limites,
    bord: hexVersRgb(c.limitesTitre),
    couleurTitre: hexVersRgb(c.limitesTitre),
    cleIcone: "limites",
  });
  liste(xL, yy, wFL, hFL + hautFL - 3, fdp.limites, LIMITES_FDP.limites, aides.limites);

  // --- Ligne 5 : conditions d'emploi / retour opérateurs / avis cellule ---
  const h5 = hCentre + hautCentre + ESP;
  const haut5 = 92;
  yy = cadre(X0, h5, w3, haut5, "10. CONDITIONS D’EMPLOI");
  liste(X0, yy, w3, h5 + haut5 - 3, fdp.conditionsEmploi, LIMITES_FDP.conditionsEmploi, aides.conditionsEmploi);
  yy = cadre(xC, h5, w3, haut5, "11. RETOUR D’EXPERIENCE DES OPERATEURS", {
    fond: c.retourOperateurs,
    bord: hexVersRgb(c.retourOperateursTitre),
    couleurTitre: hexVersRgb(c.retourOperateursTitre),
  });
  texteOuAide(xC, yy, w3, h5 + haut5 - 3, fdp.retourOperateurs, LIMITES_FDP.retourOperateurs, aides.retourOperateurs);
  yy = cadre(xD, h5, w3, haut5, "12. AVIS CELLULE", {
    fond: c.avisCellule,
    bord: hexVersRgb(c.avisCelluleTitre),
    couleurTitre: hexVersRgb(c.avisCelluleTitre),
  });
  texteOuAide(xD, yy, w3, h5 + haut5 - 3, fdp.avisCellule, LIMITES_FDP.avisCellule, aides.avisCellule);

  // --- Bandeau documents associés ---
  const hDoc = h5 + haut5 + ESP;
  t.rect(X0, Y(hDoc + 24), LARGEUR, 24, NAVY);
  t.texte(X0 + 6, Y(hDoc + 15), "13. DOCUMENTS ASSOCIES", 8, "gras", "1 1 1");
  const docs = fdp.documents;
  const entrees: [boolean, string][] = [
    [Boolean(docs.noticeUtilisateur), docs.noticeUtilisateur ? `Notice utilisateur (${docs.noticeUtilisateur})` : "Notice utilisateur"],
    [Boolean(docs.rapportEssais), docs.rapportEssais ? `Rapport d’essais (${docs.rapportEssais})` : "Rapport d’essais"],
    [docs.autres.length > 0, docs.autres.length > 0 ? `Autres : ${docs.autres.join(", ")}` : "Autres"],
  ];
  let xDoc = X0 + 122;
  for (const [ok, lib] of entrees) {
    if (xDoc > X0 + LARGEUR - 30) break;
    t.rect(xDoc, Y(hDoc + 16), 7, 7, ok ? "1 1 1" : NAVY, "1 1 1", 0.6);
    if (ok) t.cmd(`${NAVY} RG 1 w ${(xDoc + 1.5).toFixed(1)} ${Y(hDoc + 12.5).toFixed(1)} m ${(xDoc + 3).toFixed(1)} ${Y(hDoc + 14.5).toFixed(1)} l ${(xDoc + 5.8).toFixed(1)} ${Y(hDoc + 10).toFixed(1)} l S`);
    const dispo = X0 + LARGEUR - (xDoc + 10) - 4;
    const libCourt = t.decouper(lib, Math.max(8, Math.floor(dispo / 3.6)))[0] ?? lib;
    t.texte(xDoc + 10, Y(hDoc + 15), libCourt, 7.5, "italique", "0.85 0.89 0.95");
    xDoc += 10 + Math.min(dispo, t.largeur(libCourt, 7.5)) + 16;
  }

  const maj = `${LIBELLE_STATUT_FDP[fdp.statut]} · Mise à jour automatique${fdp.misAJourLe ? ` le ${fdp.misAJourLe}` : ""}`;
  const majW = t.largeur(maj, 7);
  t.texte(X0 + LARGEUR - majW, Y(hDoc + 36), maj, 7, "italique", "0.39 0.45 0.55");
}
