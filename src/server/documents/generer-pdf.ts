import "server-only";
import type { DocumentModele } from "@/lib/documents/types";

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

/**
 * Génère un document PDF 1.4 A4 autonome (sans dépendance binaire externe).
 * Polices Helvetica / Helvetica-Bold en WinAnsiEncoding pour le support complet du français.
 */
export function genererPdf(doc: DocumentModele): Uint8Array {
  const W = 595;
  const H = 842;
  const M = 44;
  const CONTENT_W = W - 2 * M;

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

  const texte = (x: number, py: number, s: string, taille = 10, gras = false, rgb = "0.1 0.12 0.16") => {
    const police = gras ? "/F2" : "/F1";
    pageCourante().push(`BT ${rgb} rg ${police} ${taille} Tf 1 0 0 1 ${x.toFixed(1)} ${py.toFixed(1)} Tm (${versWinAnsi(s)}) Tj ET`);
  };
  const rect = (x: number, py: number, w: number, h: number, fillRgb: string, strokeRgb?: string) => {
    if (strokeRgb) {
      pageCourante().push(`${fillRgb} rg ${strokeRgb} RG 0.6 w ${x.toFixed(1)} ${py.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re B`);
    } else {
      pageCourante().push(`${fillRgb} rg ${x.toFixed(1)} ${py.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`);
    }
  };

  // En-tête bleu GIX
  const headerH = 74;
  rect(M, y - headerH, CONTENT_W, headerH, "0.118 0.227 0.373");
  texte(M + 14, y - 22, `GIX GESTION  ·  ${doc.reference}`, 8.5, true, "0.78 0.86 0.96");
  const titres = decouperLignes(doc.titre, 56);
  texte(M + 14, y - 40, titres[0] ?? doc.titre, 15, true, "1 1 1");
  texte(M + 14, y - 58, decouperLignes(doc.sousTitre, 78)[0] ?? "", 9.5, false, "0.88 0.92 0.98");
  y -= headerH + 14;

  // Badge statut + date
  const metaHeader = [doc.badgeStatut ? `Statut : ${doc.badgeStatut}` : null, `Généré le : ${doc.dateGeneration}`]
    .filter(Boolean)
    .join("   |   ");
  texte(M, y - 2, metaHeader, 8.5, true, "0.28 0.34 0.44");
  y -= 16;

  // Avertissement optionnel (ex. point de non-retour)
  if (doc.avertissement) {
    const lignesAv = decouperLignes(doc.avertissement.texte, 84);
    const boxH = 26 + lignesAv.length * 12;
    assurerEspace(boxH + 8);
    const coul =
      doc.avertissement.variante === "danger"
        ? { fill: "0.99 0.93 0.93", stroke: "0.85 0.25 0.25", text: "0.6 0.1 0.1" }
        : doc.avertissement.variante === "succes"
          ? { fill: "0.92 0.98 0.94", stroke: "0.16 0.62 0.38", text: "0.08 0.42 0.22" }
          : { fill: "0.94 0.96 1", stroke: "0.24 0.45 0.82", text: "0.12 0.24 0.52" };
    rect(M, y - boxH, CONTENT_W, boxH, coul.fill, coul.stroke);
    texte(M + 10, y - 15, doc.avertissement.titre, 9.5, true, coul.text);
    lignesAv.forEach((l, i) => texte(M + 10, y - 29 - i * 12, l, 8.5, false, coul.text));
    y -= boxH + 12;
  }

  // Bloc métadonnées 2 colonnes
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

  // Sections
  for (const sec of doc.sections) {
    assurerEspace(40);
    rect(M, y - 18, CONTENT_W, 18, "0.92 0.945 0.98");
    texte(M + 8, y - 13, sec.titre, 10.5, true, "0.118 0.227 0.373");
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
      rect(M, y - 18, CONTENT_W, 18, "0.18 0.27 0.42");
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

  // Pied de page sur chaque page
  const totalPages = pages.length;
  pages.forEach((cmds, idx) => {
    cmds.push(`0.8 0.84 0.9 RG 0.6 w ${M} ${(M - 10).toFixed(1)} m ${(W - M).toFixed(1)} ${(M - 10).toFixed(1)} l S`);
    cmds.push(
      `BT 0.45 0.5 0.58 rg /F1 8 Tf 1 0 0 1 ${M} ${(M - 22).toFixed(1)} Tm (${versWinAnsi(doc.piedDePage)}) ET`,
    );
    cmds.push(
      `BT 0.45 0.5 0.58 rg /F1 8 Tf 1 0 0 1 ${(W - M - 60).toFixed(1)} ${(M - 22).toFixed(1)} Tm (${versWinAnsi(`Page ${idx + 1} / ${totalPages}`)}) ET`,
    );
  });

  // Assemblage des objets PDF
  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const fontNormalId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const pageIds: number[] = [];
  const pagesNodeId = objects.length + 1 + pages.length * 2;

  for (const cmds of pages) {
    const stream = cmds.join("\n");
    const len = Buffer.byteLength(stream, "latin1");
    const contentId = addObj(`<< /Length ${len} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesNodeId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${fontNormalId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  const realPagesId = addObj(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
  );
  const catalogId = addObj(`<< /Type /Catalog /Pages ${realPagesId} 0 R >>`);

  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [0];
  objects.forEach((body, idx) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefPos = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]!).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(pdf, "latin1"));
}
