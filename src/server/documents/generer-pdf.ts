import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TypeDocumentGenere } from "@/domain";
import type { DocumentModele, DonneesDocumentCDC, DonneesDocumentSTB } from "@/lib/documents/types";

let cacheWatermarkJpg: Buffer | null | undefined;
let cacheLogoCdcCelluleJpg: Buffer | null | undefined;
let cacheLogoCdcBoulangerieJpg: Buffer | null | undefined;

function chargerFichierTemplate(nomFichier: string): Buffer | null {
  try {
    const chemin = path.join(process.cwd(), "src/server/documents/templates", nomFichier);
    return readFileSync(chemin);
  } catch {
    return null;
  }
}

function chargerWatermarkJpg(): Buffer | null {
  if (cacheWatermarkJpg === undefined) cacheWatermarkJpg = chargerFichierTemplate("boulangix-watermark-pdf.jpg");
  return cacheWatermarkJpg;
}

function chargerLogoCdcCelluleJpg(): Buffer | null {
  if (cacheLogoCdcCelluleJpg === undefined) cacheLogoCdcCelluleJpg = chargerFichierTemplate("cdc-logo-cellule.jpg");
  return cacheLogoCdcCelluleJpg;
}

function chargerLogoCdcBoulangerieJpg(): Buffer | null {
  if (cacheLogoCdcBoulangerieJpg === undefined) {
    cacheLogoCdcBoulangerieJpg = chargerFichierTemplate("cdc-logo-boulangerie.jpg");
  }
  return cacheLogoCdcBoulangerieJpg;
}

function dimensionsJpeg(buf: Buffer): { width: number; height: number } {
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i++;
        continue;
      }
      const marker = buf[i + 1]!;
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        i += 2;
        continue;
      }
      const segLen = buf.readUInt16BE(i + 2);
      if ((marker === 0xc0 || marker === 0xc2) && i + 8 < buf.length) {
        return {
          height: buf.readUInt16BE(i + 5) || 600,
          width: buf.readUInt16BE(i + 7) || 800,
        };
      }
      if (segLen < 2) break;
      i += 2 + segLen;
    }
  }
  return { width: 800, height: 600 };
}

function decoderJpegDataUrl(dataUrl: string | null | undefined): { data: Buffer; width: number; height: number } | null {
  if (!dataUrl) return null;
  const m = dataUrl.match(/^data:image\/jpe?g;base64,(.+)$/i);
  if (!m) return null;
  const data = Buffer.from(m[1]!, "base64");
  if (data.length < 16 || data[0] !== 0xff || data[1] !== 0xd8) return null;
  const { width, height } = dimensionsJpeg(data);
  return { data, width, height };
}

/** Table partielle WinAnsi pour encoder proprement le français et la ponctuation typographique en PDF 1.4. */
const MAP_WINANSI: Record<string, number> = {
  "€": 0x80,
  "‚": 0x82,
  "„": 0x84,
  "…": 0x85,
  "†": 0x86,
  "‡": 0x87,
  "‰": 0x89,
  "Š": 0x8a,
  "‹": 0x8b,
  "Œ": 0x8c,
  "Ž": 0x8e,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "™": 0x99,
  "š": 0x9a,
  "›": 0x9b,
  "œ": 0x9c,
  "ž": 0x9e,
  "Ÿ": 0x9f,
};

function normaliserTexte(s: string): string {
  return s
    .replaceAll("→", "->")
    .replaceAll("⇄", "<->")
    .replaceAll("✓", "[OK]")
    .replaceAll("🔒", "[VERROU]")
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n");
}

function versWinAnsi(s: string): string {
  const clean = normaliserTexte(s);
  let out = "";
  for (const ch of clean) {
    const code = ch.codePointAt(0) ?? 32;
    if (code >= 0x20 && code <= 0x7e) {
      if (ch === "\\" || ch === "(" || ch === ")") out += "\\" + ch;
      else out += ch;
    } else if (code >= 0xa0 && code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, "0")}`;
    } else if (MAP_WINANSI[ch] !== undefined) {
      out += `\\${MAP_WINANSI[ch]!.toString(8).padStart(3, "0")}`;
    } else {
      out += " ";
    }
  }
  return out;
}

function decouperLignes(texte: string, maxCars: number): string[] {
  const propres = normaliserTexte(texte).split("\n");
  const lignes: string[] = [];
  for (const p of propres) {
    const mots = p.split(/\s+/).filter(Boolean);
    if (mots.length === 0) {
      lignes.push("");
      continue;
    }
    let courant = "";
    for (const mot of mots) {
      if (courant.length === 0) {
        if (mot.length <= maxCars) courant = mot;
        else {
          for (let i = 0; i < mot.length; i += maxCars) {
            lignes.push(mot.slice(i, i + maxCars));
          }
          courant = "";
        }
      } else if (courant.length + 1 + mot.length <= maxCars) {
        courant += " " + mot;
      } else {
        lignes.push(courant);
        courant = mot.length <= maxCars ? mot : mot.slice(0, maxCars);
      }
    }
    if (courant) lignes.push(courant);
  }
  return lignes;
}

function largeurApproxWinAnsi(s: string, taille: number): number {
  let w = 0;
  for (const ch of normaliserTexte(s)) {
    if (ch === "i" || ch === "l" || ch === "I" || ch === "." || ch === "," || ch === ":" || ch === " ") {
      w += 0.28;
    } else if (ch >= "A" && ch <= "Z") {
      w += 0.66;
    } else if (ch === "W" || ch === "M") {
      w += 0.85;
    } else {
      w += 0.51;
    }
  }
  return w * taille;
}

function formaterPucesStb(texte: string): string[] {
  const propre = texte.replaceAll("\r\n", "\n").trim();
  if (!propre) return ["-"];
  return propre
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => (l.startsWith("-") || l.startsWith("•") ? l : `- ${l}`));
}

function extraireStbSecours(doc: DocumentModele): DonneesDocumentSTB {
  const meta = new Map(doc.metadonnees.map((m) => [m.label.toLowerCase(), m.valeur]));
  const sectionVal = (titreContient: string) =>
    doc.sections
      .find((s) => s.titre.toLowerCase().includes(titreContient))
      ?.paragraphes?.join("\n") ?? "";

  return {
    nomProjet: meta.get("nom du projet") ?? doc.sousTitre,
    dateEmission: meta.get("date d'émission") ?? "jj/mm/aaaa",
    delai: meta.get("délai") ?? "< 18 mois",
    priorite: meta.get("priorité") ?? "P2",
    budget: meta.get("budget") === "Non renseigné" ? "" : (meta.get("budget") ?? ""),
    division: meta.get("division") === "Non renseigné" ? "" : (meta.get("division") ?? ""),
    specialite: meta.get("spécialité") === "Non renseigné" ? "" : (meta.get("spécialité") ?? ""),
    poc: meta.get("poc") === "Non renseigné" ? "" : (meta.get("poc") ?? ""),
    casUsage: sectionVal("cas"),
    contraintes: sectionVal("contraintes"),
    developpementP1: "",
    developpementP2: "",
    developpementP3: "",
    divers: sectionVal("divers"),
  };
}

function extraireCdcSecours(doc: DocumentModele): DonneesDocumentCDC {
  const sec = (n: string) =>
    doc.sections.find((s) => s.titre.startsWith(n))?.paragraphes?.join("\n") ?? "";
  return {
    nomProjet: doc.sousTitre,
    objet: sec("1."),
    justificationBesoin: "",
    anneeNotificationMarche: "",
    modifications: [],
    documentsReference: [],
    sigles: [],
    contexteBesoin: sec("4."),
    correspondants: sec("5."),
    rubriquesExigences: [],
    annexeSchemaDescription: "",
    annexeSchemaImageDataUrl: null,
    annexePlanningPhases: [],
  };
}

type StylePolice = "normal" | "gras" | "italique" | boolean;

interface ImagePdf {
  nom: string;
  data: Buffer;
  width: number;
  height: number;
}

/**
 * Génère un document PDF 1.4 A4 autonome (sans dépendance binaire externe).
 * Polices Helvetica / Helvetica-Bold / Helvetica-Oblique en WinAnsiEncoding pour le support complet du français.
 * Pour la STB et le CDC, applique fidèlement les gabarits officiels Boulangi'X (logos, filigrane, DIFFUSION RESTREINTE).
 */
export function genererPdf(doc: DocumentModele): Uint8Array {
  const W = 595;
  const H = 842;
  const M = 44;
  const CONTENT_W = W - 2 * M;

  const estStb = Boolean(doc.stbOfficiel) || doc.type === TypeDocumentGenere.STB;
  const estCdc = !estStb && (Boolean(doc.cdcOfficiel) || doc.type === TypeDocumentGenere.CDC);

  const imagesPdf: ImagePdf[] = [];
  const enregistrerImagePdf = (nom: string, data: Buffer, width: number, height: number) => {
    imagesPdf.push({ nom, data, width, height });
    return `/${nom}`;
  };

  const watermarkJpg = estStb ? chargerWatermarkJpg() : null;
  const imStbWatermark = watermarkJpg ? enregistrerImagePdf("Im1", watermarkJpg, 700, 700) : null;

  const pages: string[][] = [[]];
  let y = H - M;

  const pageCourante = () => pages[pages.length - 1]!;
  const nouvellePage = () => {
    pages.push([]);
    y = H - M;
  };
  const assurerEspace = (hauteur: number) => {
    if (y - hauteur < M + 28) nouvellePage();
  };

  const texteCmd = (
    x: number,
    py: number,
    s: string,
    taille = 10,
    style: StylePolice = "normal",
    rgb = "0.12 0.14 0.18",
  ) => {
    const police = style === true || style === "gras" ? "/F2" : style === "italique" ? "/F3" : "/F1";
    return `BT ${rgb} rg ${police} ${taille} Tf 1 0 0 1 ${x.toFixed(1)} ${py.toFixed(1)} Tm (${versWinAnsi(s)}) Tj ET`;
  };

  const texte = (
    x: number,
    py: number,
    s: string,
    taille = 10,
    style: StylePolice = "normal",
    rgb = "0.12 0.14 0.18",
  ) => {
    pageCourante().push(texteCmd(x, py, s, taille, style, rgb));
  };

  const texteCentre = (
    x: number,
    w: number,
    py: number,
    s: string,
    taille = 10,
    style: StylePolice = "normal",
    rgb = "0.12 0.14 0.18",
  ) => {
    let ligne = normaliserTexte(s).replace(/\s+/g, " ").trim();
    if (largeurApproxWinAnsi(ligne, taille) > w - 6) {
      const maxChars = Math.max(8, Math.floor((w - 8) / (taille * 0.46)));
      ligne = decouperLignes(ligne, maxChars)[0] ?? ligne;
    }
    const largeur = largeurApproxWinAnsi(ligne, taille);
    const px = Math.max(x + 3, x + (w - largeur) / 2);
    texte(px, py, ligne, taille, style, rgb);
  };

  const rectCmd = (
    x: number,
    py: number,
    w: number,
    h: number,
    fillRgb: string,
    strokeRgb?: string,
    strokeWidth = 0.65,
  ) =>
    strokeRgb
      ? `${fillRgb} rg ${strokeRgb} RG ${strokeWidth.toFixed(2)} w ${x.toFixed(1)} ${py.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re B`
      : `${fillRgb} rg ${x.toFixed(1)} ${py.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`;

  const rect = (
    x: number,
    py: number,
    w: number,
    h: number,
    fillRgb: string,
    strokeRgb?: string,
    strokeWidth = 0.65,
  ) => {
    pageCourante().push(rectCmd(x, py, w, h, fillRgb, strokeRgb, strokeWidth));
  };

  if (estStb) {
    const stb = doc.stbOfficiel ?? extraireStbSecours(doc);
    const BLEU_STB = "0.165 0.376 0.600"; // #2a6099 exact du modèle ODS
    const BORD = "0 0 0";
    const c1W = 165.6;
    const c2W = 163.2;
    const c3W = CONTENT_W - c1W - c2W; // 178.2

    // Ligne 1 : SPECIFICATION TECHNIQUE DU BESOIN
    rect(M, y - 22, CONTENT_W, 22, BLEU_STB, BORD, 0.74);
    texteCentre(M, CONTENT_W, y - 14.5, "SPECIFICATION TECHNIQUE DU BESOIN", 10, "normal", "1 1 1");
    y -= 22;

    // Ligne 2 : NOM DU PROJET (2 col) + Date d'émission (1 col)
    rect(M, y - 26, c1W + c2W, 26, BLEU_STB, BORD, 0.74);
    texteCentre(M, c1W + c2W, y - 17, stb.nomProjet.trim() || "NOM DU PROJET", 12, "gras", "1 1 1");
    rect(M + c1W + c2W, y - 26, c3W, 26, BLEU_STB, BORD, 0.74);
    texteCentre(M + c1W + c2W, c3W, y - 16.5, `Date d'émission : ${stb.dateEmission || "jj/mm/aaaa"}`, 9.5, "normal", "1 1 1");
    y -= 26;

    // Ligne 3 : Délai | Priorité | Budget
    rect(M, y - 20, c1W, 20, BLEU_STB, BORD, 0.74);
    texteCentre(M, c1W, y - 13.5, "Délai", 10, "normal", "1 1 1");
    rect(M + c1W, y - 20, c2W, 20, BLEU_STB, BORD, 0.74);
    texteCentre(M + c1W, c2W, y - 13.5, "Priorité", 10, "normal", "1 1 1");
    rect(M + c1W + c2W, y - 20, c3W, 20, BLEU_STB, BORD, 0.74);
    texteCentre(M + c1W + c2W, c3W, y - 13.5, "Budget", 10, "normal", "1 1 1");
    y -= 20;

    // Ligne 4 : valeurs Délai | Priorité | Budget
    rect(M, y - 22, c1W, 22, "1 1 1", BORD, 0.74);
    texteCentre(M, c1W, y - 14.5, stb.delai, 10, "normal", "0 0 0");
    rect(M + c1W, y - 22, c2W, 22, "1 1 1", BORD, 0.74);
    texteCentre(M + c1W, c2W, y - 14.5, stb.priorite, 10, "normal", "0 0 0");
    rect(M + c1W + c2W, y - 22, c3W, 22, "1 1 1", BORD, 0.74);
    if (stb.budget) texteCentre(M + c1W + c2W, c3W, y - 14.5, stb.budget, 10, "normal", "0 0 0");
    y -= 22;

    // Ligne 5 : Division | Spécialité | POC
    rect(M, y - 20, c1W, 20, BLEU_STB, BORD, 0.74);
    texteCentre(M, c1W, y - 13.5, "Division", 10, "normal", "1 1 1");
    rect(M + c1W, y - 20, c2W, 20, BLEU_STB, BORD, 0.74);
    texteCentre(M + c1W, c2W, y - 13.5, "Spécialité", 10, "normal", "1 1 1");
    rect(M + c1W + c2W, y - 20, c3W, 20, BLEU_STB, BORD, 0.74);
    texteCentre(M + c1W + c2W, c3W, y - 13.5, "POC", 10, "normal", "1 1 1");
    y -= 20;

    // Ligne 6 : valeurs Division | Spécialité | POC
    rect(M, y - 22, c1W, 22, "1 1 1", BORD, 0.74);
    texteCentre(M, c1W, y - 14.5, stb.division, 10, "normal", "0 0 0");
    rect(M + c1W, y - 22, c2W, 22, "1 1 1", BORD, 0.74);
    texteCentre(M + c1W, c2W, y - 14.5, stb.specialite, 10, "normal", "0 0 0");
    rect(M + c1W + c2W, y - 22, c3W, 22, "1 1 1", BORD, 0.74);
    texteCentre(M + c1W + c2W, c3W, y - 14.5, stb.poc, 10, "normal", "0 0 0");
    y -= 22;

    // Ligne 7 : grand cadre blanc du corps STB + filigrane Boulangi'X centré
    const basCadre = 48;
    const dessinerCadreEtFiligrane = (hautY: number) => {
      const boxH = hautY - basCadre;
      rect(M, basCadre, CONTENT_W, boxH, "1 1 1");
      if (imStbWatermark) {
        const imgSize = Math.min(CONTENT_W - 14, boxH - 14);
        const imgX = M + (CONTENT_W - imgSize) / 2;
        const imgY = basCadre + (boxH - imgSize) / 2;
        pageCourante().push(
          `q ${imgSize.toFixed(1)} 0 0 ${imgSize.toFixed(1)} ${imgX.toFixed(1)} ${imgY.toFixed(1)} cm ${imStbWatermark} Do Q`,
        );
      }
      pageCourante().push(
        `0 0 0 RG 0.74 w ${M.toFixed(1)} ${basCadre.toFixed(1)} ${CONTENT_W.toFixed(1)} ${boxH.toFixed(1)} re S`,
      );
    };
    dessinerCadreEtFiligrane(y);
    y -= 18;

    const assurerLigneCorps = () => {
      if (y < basCadre + 18) {
        nouvellePage();
        dessinerCadreEtFiligrane(H - M);
        y = H - M - 18;
      }
    };

    const ecrireTitreSection = (titre: string) => {
      assurerLigneCorps();
      texte(M + 8, y, titre, 10, "italique", "0.18 0.2 0.24");
      y -= 14;
    };

    const ecrireLigneTexte = (s: string, px = M + 8) => {
      assurerLigneCorps();
      texte(px, y, s, 9.5, "normal", "0.08 0.08 0.1");
      y -= 14;
    };

    const ecrireParagrapheWrap = (ligne: string) => {
      const decoupe = decouperLignes(ligne, 88);
      for (const l of decoupe) ecrireLigneTexte(l);
    };

    ecrireTitreSection("CAS USAGE :");
    for (const l of formaterPucesStb(stb.casUsage)) ecrireParagrapheWrap(l);
    y -= 12;

    ecrireTitreSection("CONTRAINTES :");
    for (const l of formaterPucesStb(stb.contraintes)) ecrireParagrapheWrap(l);
    y -= 12;

    ecrireTitreSection("DEVELOPPEMENT :");
    for (const [tag, val] of [
      ["P1", stb.developpementP1],
      ["P2", stb.developpementP2],
      ["P3", stb.developpementP3],
    ] as const) {
      const contenu = val.replaceAll("\r\n", "\n").trim();
      assurerLigneCorps();
      texte(M + 8, y, `${tag} :`, 10, "italique", "0.18 0.2 0.24");
      if (!contenu) {
        y -= 15;
      } else {
        const sousLignes = decouperLignes(contenu, 82);
        sousLignes.forEach((sl, idx) => {
          if (idx > 0) assurerLigneCorps();
          texte(M + 33, y, sl, 9.5, "normal", "0.08 0.08 0.1");
          y -= 14;
        });
        y -= 3;
      }
    }
    y -= 8;

    ecrireTitreSection("DIVERS :");
    for (const l of formaterPucesStb(stb.divers)) ecrireParagrapheWrap(l);
  } else if (estCdc) {
    const cdc = doc.cdcOfficiel ?? extraireCdcSecours(doc);
    const M_H = 48;
    const CDC_W = W - 2 * M_H;
    const TOP_Y = H - 62;
    const BOT_Y = 56;
    const BLEU_TITRE = "0 0.400 0.600"; // #006699 exact du modèle CDC
    const NOIR = "0 0 0";
    const GRIS_TEXTE = "0.08 0.10 0.14";

    const logoCellule = chargerLogoCdcCelluleJpg();
    const logoBoulangerie = chargerLogoCdcBoulangerieJpg();
    const schemaImg = decoderJpegDataUrl(cdc.annexeSchemaImageDataUrl);
    const imLogo1 = logoCellule ? enregistrerImagePdf("ImCdc1", logoCellule, 420, 420) : null;
    const imLogo2 = logoBoulangerie ? enregistrerImagePdf("ImCdc2", logoBoulangerie, 420, 420) : null;
    const imSchema = schemaImg ? enregistrerImagePdf("ImCdcAnnexe", schemaImg.data, schemaImg.width, schemaImg.height) : null;

    y = TOP_Y;
    const nouvellePageCdc = () => {
      pages.push([]);
      y = TOP_Y;
    };
    const assurerEspaceCdc = (hauteur: number) => {
      if (y - hauteur < BOT_Y) nouvellePageCdc();
    };

    // --- Page 1 : Couverture officielle ---
    const cW2 = CDC_W / 2;
    const row1H = 92;
    rect(M_H, y - row1H, cW2, row1H, "1 1 1", NOIR, 0.75);
    rect(M_H + cW2, y - row1H, cW2, row1H, "1 1 1", NOIR, 0.75);
    if (imLogo1) {
      pageCourante().push(`q 74 0 0 74 ${(M_H + 18).toFixed(1)} ${(y - row1H + 9).toFixed(1)} cm ${imLogo1} Do Q`);
    }
    if (imLogo2) {
      pageCourante().push(`q 74 0 0 74 ${(M_H + 104).toFixed(1)} ${(y - row1H + 9).toFixed(1)} cm ${imLogo2} Do Q`);
    }
    const lbW = largeurApproxWinAnsi("Boulangerie", 13);
    texte(M_H + CDC_W - lbW - 14, y - 50, "Boulangerie", 13, "gras", NOIR);
    y -= row1H + 10;

    const row2H = 60;
    rect(M_H, y - row2H, cW2, row2H, "1 1 1", NOIR, 0.75);
    rect(M_H + cW2, y - row2H, cW2, row2H, "1 1 1", NOIR, 0.75);
    texte(M_H + cW2 + 10, y - 24, "Groupe Boulanger", 11, "gras", NOIR);
    texte(M_H + cW2 + 10, y - 40, "Boulangerie Innovation Prospective", 10, "normal", GRIS_TEXTE);
    y -= row2H + 12;

    const titreProj = cdc.nomProjet.trim() || "NOM DU PROJET";
    const titreLignes = decouperLignes(titreProj, 54).slice(0, 2);
    const boxTitreH = titreLignes.length > 1 ? 78 : 66;
    rect(M_H, y - boxTitreH, CDC_W, boxTitreH, "1 1 1", NOIR, 0.75);
    texteCentre(M_H, CDC_W, y - 24, "CAHIER DES CHARGES (CDC)", 14, "gras", NOIR);
    titreLignes.forEach((l, idx) => {
      texteCentre(M_H, CDC_W, y - 46 - idx * 15, l, titreLignes.length > 1 ? 12 : 13, "gras", NOIR);
    });
    y -= boxTitreH + 12;

    // Tableau 4 (Objet / Justification / Année)
    const objLignesCov = decouperLignes(cdc.objet || "—", 82).slice(0, 3);
    const objH = Math.max(38, 22 + objLignesCov.length * 12);
    rect(M_H, y - objH, CDC_W, objH, "1 1 1", NOIR, 0.75);
    texte(M_H + 8, y - 14, "Objet :", 9.5, "gras", NOIR);
    objLignesCov.forEach((l, idx) => texte(M_H + 8, y - 27 - idx * 12, l, 9, "normal", GRIS_TEXTE));
    y -= objH;

    const justLignesCov = decouperLignes(cdc.justificationBesoin || "—", 82).slice(0, 3);
    const justH = Math.max(42, 22 + justLignesCov.length * 12);
    rect(M_H, y - justH, CDC_W, justH, "1 1 1", NOIR, 0.75);
    texte(M_H + 8, y - 14, "Justification du besoin :", 9.5, "gras", NOIR);
    justLignesCov.forEach((l, idx) => texte(M_H + 8, y - 27 - idx * 12, l, 9, "normal", GRIS_TEXTE));
    y -= justH;

    const anneeH = 22;
    rect(M_H, y - anneeH, CDC_W, anneeH, "1 1 1", NOIR, 0.75);
    texte(
      M_H + 8,
      y - 14.5,
      `Année prévue pour la notification du marché : ${cdc.anneeNotificationMarche || "—"}`,
      9.5,
      "gras",
      NOIR,
    );
    y -= anneeH + 12;

    // Tableau 5 (Modifications successives)
    const modRowsCov = [...cdc.modifications];
    while (modRowsCov.length < 3) modRowsCov.push({ indiceDate: "", descriptif: "", partiesConcernees: "" });
    const mW1 = 122;
    const mW2 = 207;
    const mW3 = CDC_W - mW1 - mW2;
    rect(M_H, y - 18, CDC_W, 18, "1 1 1", NOIR, 0.75);
    texte(M_H + 6, y - 12.5, "Modifications successives", 9.5, "gras", NOIR);
    y -= 18;
    rect(M_H, y - 18, mW1, 18, "1 1 1", NOIR, 0.75);
    texte(M_H + 6, y - 12.5, "Indice et date", 9, "gras", NOIR);
    rect(M_H + mW1, y - 18, mW2, 18, "1 1 1", NOIR, 0.75);
    texte(M_H + mW1 + 6, y - 12.5, "Descriptif des évolutions", 9, "gras", NOIR);
    rect(M_H + mW1 + mW2, y - 18, mW3, 18, "1 1 1", NOIR, 0.75);
    texte(M_H + mW1 + mW2 + 6, y - 12.5, "Parties concernées", 9, "gras", NOIR);
    y -= 18;

    for (let i = 0; i < modRowsCov.length; i++) {
      const m = modRowsCov[i]!;
      const c1 = m.indiceDate ? decouperLignes(m.indiceDate, 20).slice(0, 3) : [];
      const c2 = m.descriptif ? decouperLignes(m.descriptif, 36).slice(0, 4) : [];
      const c3 = m.partiesConcernees ? decouperLignes(m.partiesConcernees, 27).slice(0, 3) : [];
      const nbL = Math.max(1, c1.length, c2.length, c3.length);
      const rH = Math.max(18, 8 + nbL * 11);
      if (y - rH < BOT_Y + 26) break;
      rect(M_H, y - rH, mW1, rH, "1 1 1", NOIR, 0.75);
      c1.forEach((l, li) => texte(M_H + 6, y - 12.5 - li * 11, l, 8.5, "normal", GRIS_TEXTE));
      rect(M_H + mW1, y - rH, mW2, rH, "1 1 1", NOIR, 0.75);
      c2.forEach((l, li) => texte(M_H + mW1 + 6, y - 12.5 - li * 11, l, 8.5, "normal", GRIS_TEXTE));
      rect(M_H + mW1 + mW2, y - rH, mW3, rH, "1 1 1", NOIR, 0.75);
      c3.forEach((l, li) => texte(M_H + mW1 + mW2 + 6, y - 12.5 - li * 11, l, 8.5, "normal", GRIS_TEXTE));
      y -= rH;
    }
    const mentionCoverY = Math.max(BOT_Y + 14, y - 24);

    // --- Page 2 réservée pour la Table des matières ---
    nouvellePageCdc();
    const tocPageIndex = pages.length - 1;

    // --- Page 3+ : Contenu principal ---
    nouvellePageCdc();
    const tocEntries: { titre: string; niveau: 1 | 2; page: number }[] = [];

    const ecrireH1Cdc = (numero: number, titre: string) => {
      assurerEspaceCdc(44);
      y -= 6;
      const label = `${numero}. ${titre}`;
      tocEntries.push({ titre: label, niveau: 1, page: pages.length });
      texte(M_H, y, label.toUpperCase(), 11.5, "gras", BLEU_TITRE);
      y -= 18;
    };

    const ecrireH2Cdc = (label: string) => {
      assurerEspaceCdc(32);
      y -= 4;
      tocEntries.push({ titre: label, niveau: 2, page: pages.length });
      const lines = decouperLignes(label, 78);
      for (const l of lines) {
        assurerEspaceCdc(16);
        texte(M_H, y, l, 10.5, "gras", GRIS_TEXTE);
        y -= 15;
      }
    };

    const ecrireParagrapheCdc = (txt: string, indent = 0, maxCars = 88) => {
      const lines = decouperLignes(txt || "—", maxCars);
      for (const l of lines) {
        assurerEspaceCdc(15);
        texte(M_H + indent, y, l, 9.5, "normal", GRIS_TEXTE);
        y -= 13.5;
      }
      y -= 4;
    };

    // 1. Objet
    ecrireH1Cdc(1, "Objet");
    ecrireParagrapheCdc(cdc.objet || "—");

    // 2. Principaux documents de référence
    ecrireH1Cdc(2, "Principaux documents de référence");
    if (cdc.documentsReference.length > 0) {
      for (const d of cdc.documentsReference) {
        ecrireParagrapheCdc(`• ${d}`, 10, 84);
      }
    } else {
      ecrireParagrapheCdc("—");
    }

    // 3. Terminologie, sigles et abréviations
    ecrireH1Cdc(3, "Terminologie, sigles et abréviations");
    const sigW1 = 175;
    const sigW2 = CDC_W - sigW1;
    assurerEspaceCdc(40);
    rect(M_H, y - 20, sigW1, 20, "0.95 0.96 0.98", NOIR, 0.75);
    texte(M_H + 6, y - 13.5, "Sigle", 9.5, "gras", NOIR);
    rect(M_H + sigW1, y - 20, sigW2, 20, "0.95 0.96 0.98", NOIR, 0.75);
    texte(M_H + sigW1 + 6, y - 13.5, "Signification", 9.5, "gras", NOIR);
    y -= 20;

    const sigleRows = [...cdc.sigles];
    while (sigleRows.length < 3) sigleRows.push({ sigle: "", signification: "" });
    for (const s of sigleRows) {
      const c1 = decouperLignes(s.sigle || " ", 28).slice(0, 3);
      const c2 = decouperLignes(s.signification || " ", 52).slice(0, 4);
      const nbL = Math.max(1, c1.length, c2.length);
      const rH = 8 + nbL * 11;
      assurerEspaceCdc(rH + 4);
      rect(M_H, y - rH, sigW1, rH, "1 1 1", NOIR, 0.75);
      rect(M_H + sigW1, y - rH, sigW2, rH, "1 1 1", NOIR, 0.75);
      if (s.sigle) c1.forEach((l, li) => texte(M_H + 6, y - 12 - li * 11, l, 9, "gras", GRIS_TEXTE));
      if (s.signification) c2.forEach((l, li) => texte(M_H + sigW1 + 6, y - 12 - li * 11, l, 9, "normal", GRIS_TEXTE));
      y -= rH;
    }
    y -= 10;

    // 4. Contexte du besoin
    ecrireH1Cdc(4, "Contexte du besoin");
    ecrireParagrapheCdc(cdc.contexteBesoin || "—");

    // 5. Correspondants
    ecrireH1Cdc(5, "Correspondants");
    ecrireParagrapheCdc(cdc.correspondants || "—");

    // 6. Exigences techniques
    ecrireH1Cdc(6, "Exigences techniques");
    ecrireParagrapheCdc("Les exigences sont à considérer et définies comme suit :");
    ecrireParagrapheCdc(
      "• Primordial (P) : c’est le noyau dur des exigences qui correspond au besoin prioritaire du système à réaliser ; leur satisfaction est obligatoire.",
      10,
      82,
    );
    ecrireParagrapheCdc(
      "• Souhaitable (S) : ce niveau est affecté aux exigences correspondant au besoin que le système est destiné à remplir de manière occasionnelle et qu’il serait intéressant de réaliser si leur impact, en particulier financier, est acceptable ; leur satisfaction est facultative mais fait l’objet d’une évaluation. Les exigences en S pourront faire l’objet d’un avenant si nécessaire.",
      10,
      82,
    );

    cdc.rubriquesExigences.forEach((rub, ri) => {
      ecrireH2Cdc(`6.${ri + 1}. ${rub.titre || `Rubrique ${ri + 1}`}`);
      rub.exigences.forEach((ex, ei) => {
        const tag = `Exi_item ${ri + 1}_${ei + 1} : (${ex.priorite})`;
        const lines = decouperLignes(ex.description || "—", 80);
        assurerEspaceCdc(20);
        texte(M_H + 14, y, tag, 9.5, "gras", NOIR);
        if (lines.length === 1 && largeurApproxWinAnsi(tag, 9.5) < 130) {
          texte(M_H + 14 + largeurApproxWinAnsi(tag, 9.5) + 8, y, lines[0] ?? "", 9.5, "normal", GRIS_TEXTE);
          y -= 14;
        } else {
          y -= 13;
          lines.forEach((l) => {
            assurerEspaceCdc(14);
            texte(M_H + 22, y, l, 9.5, "normal", GRIS_TEXTE);
            y -= 13;
          });
        }
        y -= 3;
      });
    });

    // 7. Annexes
    ecrireH1Cdc(7, "Annexes");
    ecrireH2Cdc("7.1. Annexe 1 : Schéma générique.");
    if (cdc.annexeSchemaDescription) {
      ecrireParagrapheCdc(cdc.annexeSchemaDescription);
    } else if (!imSchema) {
      ecrireParagrapheCdc("—");
    }
    if (imSchema && schemaImg) {
      const maxW = 420;
      const maxH = 260;
      const ratio = schemaImg.width / Math.max(1, schemaImg.height);
      let drawW = maxW;
      let drawH = drawW / ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * ratio;
      }
      assurerEspaceCdc(drawH + 14);
      const imgX = M_H + (CDC_W - drawW) / 2;
      const imgY = y - drawH;
      pageCourante().push(
        `q ${drawW.toFixed(1)} 0 0 ${drawH.toFixed(1)} ${imgX.toFixed(1)} ${imgY.toFixed(1)} cm ${imSchema} Do Q`,
      );
      y -= drawH + 12;
    }

    ecrireH2Cdc("7.2. Annexe 2 : Planning prévisionnel");
    if (cdc.annexePlanningPhases.length > 0) {
      for (const ph of cdc.annexePlanningPhases) {
        ecrireParagrapheCdc(`${ph.titre}${ph.titre ? " : " : ""}${ph.description}`, 8, 84);
      }
    } else {
      ecrireParagrapheCdc("—");
    }

    // Signatures (solidaires sur la même page)
    assurerEspaceCdc(135);
    y -= 14;
    texte(M_H, y, "Lu et approuvé,", 10.5, "gras", NOIR);
    y -= 24;

    const sW = CDC_W / 3;
    const sC1 = M_H;
    const sC2 = M_H + sW;
    const sC3 = M_H + 2 * sW;

    texteCentre(sC1, sW, y, "À ..............., le ..........", 9.5, "normal", NOIR);
    texteCentre(sC2, sW, y, "À Versailles, le", 9.5, "normal", NOIR);
    texteCentre(sC3, sW, y, "À VERSAILLES, le ..........", 9.5, "normal", NOIR);
    y -= 26;

    texteCentre(sC1, sW, y, "Monsieur l'industriel", 9.5, "normal", NOIR);

    texteCentre(sC2, sW, y, "Le Polytechnicien", 9.5, "normal", NOIR);
    texteCentre(sC2, sW, y - 13, "Zev HAMERLYNCK", 9.5, "gras", NOIR);
    texteCentre(sC2, sW, y - 26, "commandant la Division Technique", 9, "normal", NOIR);
    texteCentre(sC2, sW, y - 38, "Boulanger", 9, "normal", NOIR);

    texteCentre(sC3, sW, y, "Le Polytechnicien", 9.5, "normal", NOIR);
    texteCentre(sC3, sW, y - 13, "Samuel LELOUCH", 9.5, "gras", NOIR);
    texteCentre(sC3, sW, y - 26, "commandant Boulanger", 9, "normal", NOIR);
    texteCentre(sC3, sW, y - 38, "Représentant du pouvoir adjudicateur", 9, "normal", NOIR);

    // Remplissage Page 2 : Table des matières avec numéros de pages exacts
    const tocCmds = pages[tocPageIndex]!;
    let tocY = TOP_Y;
    tocCmds.push(texteCmd(M_H, tocY, "Table des matières", 14, "gras", BLEU_TITRE));
    tocY -= 28;
    for (const ent of tocEntries) {
      if (tocY < BOT_Y + 12) break;
      const isH1 = ent.niveau === 1;
      const px = isH1 ? M_H : M_H + 16;
      const tSize = isH1 ? 10 : 9.5;
      const label = decouperLignes(ent.titre, 68)[0] ?? ent.titre;
      const pageTxt = String(ent.page);
      const pw = largeurApproxWinAnsi(pageTxt, tSize);
      tocCmds.push(texteCmd(px, tocY, label, tSize, isH1 ? "gras" : "normal", GRIS_TEXTE));
      tocCmds.push(texteCmd(M_H + CDC_W - pw, tocY, pageTxt, tSize, isH1 ? "gras" : "normal", GRIS_TEXTE));
      tocY -= isH1 ? 19 : 16;
    }

    // Mention du nombre total de pages sur la page de garde (page 1)
    const totalCdc = pages.length;
    const mentionPage = `Le présent document comprend ${totalCdc} pages, y compris celle-ci, numérotées de 1 à ${totalCdc}.`;
    const mw = largeurApproxWinAnsi(mentionPage, 9.5);
    pages[0]!.push(texteCmd(M_H + (CDC_W - mw) / 2, mentionCoverY, mentionPage, 9.5, "italique", GRIS_TEXTE));
  } else {
    // En-tête bleu ardoise sobre GIX (autres documents)
    const headerH = 74;
    rect(M, y - headerH, CONTENT_W, headerH, "0.165 0.329 0.510");
    texte(M + 14, y - 22, `GIX GESTION  ·  ${doc.reference}`, 8.5, true, "0.82 0.88 0.96");
    const titres = decouperLignes(doc.titre, 56);
    texte(M + 14, y - 40, titres[0] ?? doc.titre, 15, true, "1 1 1");
    texte(M + 14, y - 58, decouperLignes(doc.sousTitre, 78)[0] ?? "", 9.5, false, "0.88 0.92 0.98");
    y -= headerH + 14;

    const metaHeader = [doc.badgeStatut ? `Statut : ${doc.badgeStatut}` : null, `Généré le : ${doc.dateGeneration}`]
      .filter(Boolean)
      .join("   |   ");
    texte(M, y - 2, metaHeader, 8.5, true, "0.28 0.34 0.44");
    y -= 16;

    if (doc.avertissement) {
      const lignesAv = decouperLignes(doc.avertissement.texte, 84);
      const boxH = 26 + lignesAv.length * 12;
      assurerEspace(boxH + 8);
      const coul =
        doc.avertissement.variante === "danger"
          ? { fill: "0.99 0.94 0.94", stroke: "0.78 0.28 0.28", text: "0.55 0.14 0.14" }
          : doc.avertissement.variante === "succes"
            ? { fill: "0.93 0.98 0.95", stroke: "0.16 0.56 0.35", text: "0.08 0.40 0.22" }
            : { fill: "0.94 0.96 0.99", stroke: "0.24 0.42 0.72", text: "0.14 0.24 0.48" };
      rect(M, y - boxH, CONTENT_W, boxH, coul.fill, coul.stroke);
      texte(M + 10, y - 15, doc.avertissement.titre, 9.5, true, coul.text);
      lignesAv.forEach((l, i) => texte(M + 10, y - 29 - i * 12, l, 8.5, false, coul.text));
      y -= boxH + 12;
    }

    if (doc.metadonnees.length > 0) {
      const lignesMeta = Math.ceil(doc.metadonnees.length / 2);
      const boxH = 14 + lignesMeta * 26;
      assurerEspace(boxH + 10);
      rect(M, y - boxH, CONTENT_W, boxH, "0.96 0.97 0.985", "0.85 0.88 0.92");
      doc.metadonnees.forEach((m, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const px = M + 12 + col * (CONTENT_W / 2);
        const py = y - 16 - row * 26;
        texte(px, py, m.label.toUpperCase(), 7.5, true, "0.42 0.48 0.56");
        texte(px, py - 11, decouperLignes(m.valeur, 42)[0] ?? "—", 9, false, "0.1 0.12 0.16");
      });
      y -= boxH + 14;
    }

    for (const sec of doc.sections) {
      assurerEspace(40);
      rect(M, y - 18, CONTENT_W, 18, "0.93 0.95 0.98");
      texte(M + 8, y - 13, sec.titre, 10.5, true, "0.165 0.329 0.510");
      y -= 26;

      for (const para of sec.paragraphes ?? []) {
        const lines = decouperLignes(para, 90);
        for (const l of lines) {
          assurerEspace(14);
          texte(M + 4, y, l, 9.5, false);
          y -= 13;
        }
        y -= 4;
      }

      for (const ch of sec.champs ?? []) {
        const lines = decouperLignes(ch.valeur, 88);
        assurerEspace(16 + lines.length * 13);
        texte(M + 4, y, `${ch.label} :`, 9, true, "0.25 0.31 0.4");
        y -= 13;
        for (const l of lines) {
          assurerEspace(14);
          texte(M + 10, y, l, 9.5, false);
          y -= 13;
        }
        y -= 4;
      }

      if (sec.tableau && sec.tableau.entetes.length > 0) {
        const n = sec.tableau.entetes.length;
        const colW = CONTENT_W / n;
        const maxChars = Math.max(10, Math.floor((colW - 8) / 4.8));
        assurerEspace(26);
        rect(M, y - 18, CONTENT_W, 18, "0.20 0.31 0.46");
        sec.tableau.entetes.forEach((ent, ci) => {
          texte(M + 5 + ci * colW, y - 12, decouperLignes(ent, maxChars)[0] ?? ent, 8, true, "1 1 1");
        });
        y -= 18;

        sec.tableau.lignes.forEach((row, ri) => {
          const wrappedCols = row.map((cell) => decouperLignes(cell ?? "", maxChars).slice(0, 4));
          const maxLines = Math.max(1, ...wrappedCols.map((c) => c.length));
          const rowH = 8 + maxLines * 11;
          assurerEspace(rowH + 4);
          rect(M, y - rowH, CONTENT_W, rowH, ri % 2 === 0 ? "1 1 1" : "0.97 0.98 0.99", "0.86 0.89 0.93");
          wrappedCols.forEach((cellLines, ci) => {
            cellLines.forEach((cl, li) => {
              texte(M + 5 + ci * colW, y - 11 - li * 11, cl, 8, false, "0.12 0.15 0.2");
            });
          });
          y -= rowH;
        });
        y -= 8;
      }
      y -= 6;
    }
  }

  // En-tête / Pied de page sur chaque page
  const totalPages = pages.length;
  pages.forEach((cmds, idx) => {
    if (estStb) {
      const mention = "DIFFUSION RESTREINTE";
      const mentionW = largeurApproxWinAnsi(mention, 9.5);
      const mentionX = (W - mentionW) / 2;
      cmds.push(texteCmd(mentionX, H - 26, mention, 9.5, "normal", "1 0 0"));
      cmds.push(texteCmd(mentionX, 22, mention, 9.5, "normal", "1 0 0"));
      const pagination = `${idx + 1}/${totalPages}`;
      const pagW = largeurApproxWinAnsi(pagination, 9.5);
      cmds.push(texteCmd(W - M - pagW, 22, pagination, 9.5, "normal", "0 0 0"));
    } else if (estCdc) {
      const M_H = 48;
      const CDC_W = W - 2 * M_H;
      cmds.push(rectCmd(M_H, H - 44, CDC_W, 22, "1 1 1", "1 0.259 0.055", 0.75));
      const mention = "DIFFUSION RESTREINTE";
      const mW = largeurApproxWinAnsi(mention, 13);
      cmds.push(texteCmd(M_H + (CDC_W - mW) / 2, H - 37.5, mention, 13, "gras", "0.788 0.129 0.118"));
      cmds.push(texteCmd(M_H, 26, "Cellule Boulanger", 8.5, "normal", "0.25 0.30 0.38"));
      const pagCdc = `Page ${idx + 1} sur ${totalPages}`;
      const pW = largeurApproxWinAnsi(pagCdc, 8.5);
      cmds.push(texteCmd(M_H + CDC_W - pW, 26, pagCdc, 8.5, "normal", "0.25 0.30 0.38"));
    } else {
      cmds.push(`0.8 0.84 0.9 RG 0.6 w ${M} ${(M - 10).toFixed(1)} m ${(W - M).toFixed(1)} ${(M - 10).toFixed(1)} l S`);
      cmds.push(
        `BT 0.45 0.5 0.58 rg /F1 8 Tf 1 0 0 1 ${M} ${(M - 22).toFixed(1)} Tm (${versWinAnsi(doc.piedDePage)}) ET`,
      );
      cmds.push(
        `BT 0.45 0.5 0.58 rg /F1 8 Tf 1 0 0 1 ${(W - M - 60).toFixed(1)} ${(M - 22).toFixed(1)} Tm (${versWinAnsi(`Page ${idx + 1} / ${totalPages}`)}) ET`,
      );
    }
  });

  // Assemblage binaire propre des objets PDF
  const objects: Buffer[] = [];
  const addAsciiObj = (body: string) => {
    objects.push(Buffer.from(body, "latin1"));
    return objects.length;
  };

  const fontNormalId = addAsciiObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBoldId = addAsciiObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const fontItalicId = addAsciiObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>");

  const xobjectEntries: string[] = [];
  for (const img of imagesPdf) {
    const head = Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`,
      "latin1",
    );
    const tail = Buffer.from("\nendstream", "latin1");
    objects.push(Buffer.concat([head, img.data, tail]));
    xobjectEntries.push(`/${img.nom} ${objects.length} 0 R`);
  }

  const pageIds: number[] = [];
  const pagesNodeId = objects.length + 1 + pages.length * 2;
  const xobjectDict = xobjectEntries.length > 0 ? ` /XObject << ${xobjectEntries.join(" ")} >>` : "";

  for (const cmds of pages) {
    const stream = cmds.join("\n");
    const streamBuf = Buffer.from(stream, "latin1");
    const contentHead = Buffer.from(`<< /Length ${streamBuf.length} >>\nstream\n`, "latin1");
    const contentTail = Buffer.from("\nendstream", "latin1");
    objects.push(Buffer.concat([contentHead, streamBuf, contentTail]));
    const contentId = objects.length;

    const pageId = addAsciiObj(
      `<< /Type /Page /Parent ${pagesNodeId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${fontNormalId} 0 R /F2 ${fontBoldId} 0 R /F3 ${fontItalicId} 0 R >>${xobjectDict} >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  const realPagesId = addAsciiObj(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
  );
  const catalogId = addAsciiObj(`<< /Type /Catalog /Pages ${realPagesId} 0 R >>`);

  const chunks: Buffer[] = [];
  let bytePos = 0;
  const pushBuf = (b: Buffer) => {
    chunks.push(b);
    bytePos += b.length;
  };
  const pushLatin1 = (s: string) => pushBuf(Buffer.from(s, "latin1"));

  pushLatin1("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const offsets: number[] = [0];
  objects.forEach((objBuf, idx) => {
    offsets.push(bytePos);
    pushLatin1(`${idx + 1} 0 obj\n`);
    pushBuf(objBuf);
    pushLatin1("\nendobj\n");
  });

  const xrefPos = bytePos;
  pushLatin1(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushLatin1(`${String(offsets[i]!).padStart(10, "0")} 00000 n \n`);
  }
  pushLatin1(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`);

  return new Uint8Array(Buffer.concat(chunks));
}
