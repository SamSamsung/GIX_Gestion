import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

export interface ImageChargee {
  data: Buffer;
  ext: "jpg" | "png";
  mime: "image/jpeg" | "image/png";
  width: number;
  height: number;
}

const cacheImages = new Map<string, ImageChargee | null>();

/**
 * Résout un chemin de configuration vers le disque local :
 * - si le chemin commence par `/` (ex. `/images/logo.png`), il pointe dans `public/` ;
 * - sinon il est résolu relativement à la racine du dépôt.
 */
export function resoudreCheminConfig(chemin: string): string {
  const propre = chemin.trim().replace(/^\/+/, "");
  if (propre.startsWith("public/")) {
    return path.join(process.cwd(), "public", propre.slice("public/".length));
  }
  if (chemin.trim().startsWith("/")) {
    return path.join(process.cwd(), "public", propre);
  }
  if (propre.startsWith("src/server/documents/templates/")) {
    return path.join(
      process.cwd(),
      "src",
      "server",
      "documents",
      "templates",
      propre.slice("src/server/documents/templates/".length),
    );
  }
  return path.join(/*turbopackIgnore: true*/ process.cwd(), propre);
}

export function detecterFormatImage(buf: Buffer): "jpg" | "png" | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  return null;
}

export function dimensionsImage(buf: Buffer, ext: "jpg" | "png"): { width: number; height: number } {
  if (ext === "png" && buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return {
      width: buf.readUInt32BE(16) || 800,
      height: buf.readUInt32BE(20) || 600,
    };
  }
  if (ext === "jpg" && buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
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

/** Charge une image depuis un chemin configuré (avec mise en cache mémoire par chemin résolu). */
export function chargerImageConfig(chemin: string): ImageChargee | null {
  const abs = resoudreCheminConfig(chemin);
  if (cacheImages.has(abs)) return cacheImages.get(abs) ?? null;
  try {
    const data = readFileSync(/*turbopackIgnore: true*/ abs);
    const ext = detecterFormatImage(data) ?? (abs.toLowerCase().endsWith(".png") ? "png" : "jpg");
    const mime = ext === "png" ? "image/png" : "image/jpeg";
    const { width, height } = dimensionsImage(data, ext);
    const loaded: ImageChargee = { data, ext, mime, width, height };
    cacheImages.set(abs, loaded);
    return loaded;
  } catch {
    cacheImages.set(abs, null);
    return null;
  }
}

/** Décode une data URL JPEG ou PNG issue de l'éditeur (ex. Annexe 1 du CDC). */
export function decoderImageDataUrl(dataUrl: string | null | undefined): ImageChargee | null {
  if (!dataUrl) return null;
  const m = dataUrl.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const ext = m[1] === "png" ? "png" : "jpg";
  const mime = ext === "png" ? "image/png" : "image/jpeg";
  const data = Buffer.from(m[2]!, "base64");
  const { width, height } = dimensionsImage(data, ext);
  return { data, ext, mime, width, height };
}
