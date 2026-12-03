import { describe, expect, it } from "vitest";
import { DUREE_SESSION_S, decoderSession, encoderSession } from "@/server/auth/session-cookie";

describe("cookie de session signé", () => {
  it("aller-retour", () => {
    expect(decoderSession(encoderSession("usr_1"))).toBe("usr_1");
  });
  it("refuse un cookie modifié (usurpation)", () => {
    const [, sig] = encoderSession("usr_1").split(".");
    const charge = Buffer.from(JSON.stringify({ sub: "usr_admin", exp: 9e9 })).toString("base64url");
    expect(decoderSession(`${charge}.${sig}`)).toBeNull();
  });
  it("refuse un cookie expiré ou mal formé", () => {
    const t = Date.now();
    expect(decoderSession(encoderSession("usr_1", t), t + (DUREE_SESSION_S + 1) * 1000)).toBeNull();
    expect(decoderSession("n'importe quoi")).toBeNull();
    expect(decoderSession(undefined)).toBeNull();
  });
});
