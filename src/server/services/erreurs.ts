/** Règle métier non respectée : le message est destiné à l'utilisateur. */
export class RegleMetierError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegleMetierError";
  }
}

export { AccesRefuseError } from "@/server/access/session";
