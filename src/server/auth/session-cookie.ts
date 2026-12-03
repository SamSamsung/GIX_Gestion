import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Cookie de session signé (HMAC-SHA256) : impossible de se faire passer
 * pour un autre utilisateur en modifiant le cookie à la main.
 * TODO: brancher SSO interne — la session sera gérée selon les règles du SSO.
 */
export const NOM_COOKIE_SESSION = "gix_session";
export const DUREE_SESSION_S = 60 * 60 * 10; // 10 h

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET (≥ 32 caractères) est obligatoire en production.");
  }
  return "dev-uniquement-secret-de-session-non-confidentiel";
}

const signer = (valeur: string) => createHmac("sha256", secret()).update(valeur).digest("base64url");

export function encoderSession(utilisateurId: string, maintenantMs = Date.now()): string {
  const charge = Buffer.from(
    JSON.stringify({ sub: utilisateurId, exp: Math.floor(maintenantMs / 1000) + DUREE_SESSION_S }),
  ).toString("base64url");
  return `${charge}.${signer(charge)}`;
}

/** Renvoie l'id utilisateur si le jeton est authentique et non expiré. */
export function decoderSession(jeton: string | undefined, maintenantMs = Date.now()): string | null {
  if (!jeton) return null;
  const [charge, signature] = jeton.split(".");
  if (!charge || !signature) return null;
  const attendue = Buffer.from(signer(charge));
  const recue = Buffer.from(signature);
  if (attendue.length !== recue.length || !timingSafeEqual(attendue, recue)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(charge, "base64url").toString()) as {
      sub?: unknown;
      exp?: unknown;
    };
    if (typeof sub !== "string" || typeof exp !== "number") return null;
    return exp * 1000 > maintenantMs ? sub : null;
  } catch {
    return null;
  }
}
