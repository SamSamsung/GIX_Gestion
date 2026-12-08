import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { TypeDocumentGenere } from "@/domain";
import type { DocumentModele, DonneesDocumentSTB } from "@/lib/documents/types";

let cacheWatermarkJpg: Buffer | null | undefined;

function chargerWatermarkJpg(): Buffer | null {
  if (cacheWatermarkJpg !== undefined) return cacheWatermarkJpg;
  try {
    const chemin = path.join(process.cwd(), "src/server/documents/templates/boulangix-watermark-pdf.jpg");
    cacheWatermarkJpg = readFileSync(chemin);
  } catch {
    cacheWatermarkJpg = null;
  }
  return cacheWatermarkJpg;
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

type StylePolice = "normal" | "gras" | "italique" | boolean;

/**
 * Génère un document PDF 1.4 A4 autonome (sans dépendance binaire externe).
 * Polices Helvetica / Helvetica-Bold / Helvetica-Oblique en WinAnsiEncoding pour le support complet du français.
 * Pour la STB, applique fidèlement le gabarit officiel (tableau #2a6099, filigrane Boulangi'X, mentions DIFFUSION RESTREINTE).
 */
export function genererPdf(doc: DocumentModele): Uint8Array {
  const W = 595;
  const H = 842;
  const M = 44;
  const CONTENT_W = W - 2 * M;

  const estStb = Boolean(doc.stbOfficiel) || doc.type === TypeDocumentGenere.STB;
  const watermarkJpg = estStb ? chargerWatermarkJpg() : null;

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
    const maxChars = Math.max(8, Math.floor((w - 10) / (taille * 0.52)));
    const ligne = decouperLignes(s, maxChars)[0] ?? "";
    const largeur = largeurApproxWinAnsi(ligne, taille);
    const px = Math.max(x + 4, x + (w - largeur) / 2);
    texte(px, py, ligne, taille, style, rgb);
  };

  const rect = (
    x: number,
    py: number,
    w: number,
    h: number,
    fillRgb: string,
    strokeRgb?: string,
    strokeWidth = 0.65,
  ) => {
    if (strokeRgb) {
      pageCourante().push(
        `${fillRgb} rg ${strokeRgb} RG ${strokeWidth.toFixed(2)} w ${x.toFixed(1)} ${py.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re B`,
      );
    } else {
      pageCourante().push(`${fillRgb} rg ${x.toFixed(1)} ${py.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
    }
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
      if (watermarkJpg) {
        const imgSize = Math.min(CONTENT_W - 14, boxH - 14);
        const imgX = M + (CONTENT_W - imgSize) / 2;
        const imgY = basCadre + (boxH - imgSize) / 2;
        pageCourante().push(
          `q ${imgSize.toFixed(1)} 0 0 ${imgSize.toFixed(1)} ${imgX.toFixed(1)} ${imgY.toFixed(1)} cm /Im1 Do Q`,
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

  let watermarkObjId: number | null = null;
  if (watermarkJpg) {
    const head = Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width 700 /Height 700 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${watermarkJpg.length} >>\nstream\n`,
      "latin1",
    );
    const tail = Buffer.from("\nendstream", "latin1");
    objects.push(Buffer.concat([head, watermarkJpg, tail]));
    watermarkObjId = objects.length;
  }

  const pageIds: number[] = [];
  const pagesNodeId = objects.length + 1 + pages.length * 2;
  const xobjectDict = watermarkObjId ? ` /XObject << /Im1 ${watermarkObjId} 0 R >>` : "";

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
