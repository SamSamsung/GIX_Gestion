import { randomUUID } from "node:crypto";
import type { Id } from "@/domain";
import { EntiteIntrouvableError, type Filtre, type OptionsListe } from "../repositories";

type AvecId = { id: Id };

const copie = <T>(v: T): T => structuredClone(v);

/** Teste une entité contre un `Filtre` (sémantique décrite dans repositories.ts). */
export function correspond<T extends object>(entite: T, filtre: Filtre<T> | undefined): boolean {
  if (!filtre) return true;
  for (const [cle, attendu] of Object.entries(filtre) as [keyof T, unknown][]) {
    if (attendu === undefined) continue;
    const valeur = entite[cle];
    const acceptes = Array.isArray(attendu) ? attendu : [attendu];
    if (Array.isArray(valeur)) {
      if (!valeur.some((v) => acceptes.includes(v))) return false;
    } else if (!acceptes.includes(valeur)) {
      return false;
    }
  }
  return true;
}

export function trier<T>(liste: T[], options: OptionsListe<T> | undefined): T[] {
  if (!options) return liste;
  let res = liste;
  const { trierPar, ordre = "asc", limite } = options;
  if (trierPar) {
    const sens = ordre === "asc" ? 1 : -1;
    res = [...res].sort((a, b) => {
      const va = a[trierPar];
      const vb = b[trierPar];
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      return va < vb ? -sens : sens;
    });
  }
  return limite !== undefined ? res.slice(0, limite) : res;
}

export const nouvelId = (prefixe: string): Id => `${prefixe}_${randomUUID().slice(0, 8)}`;
export const maintenant = () => new Date().toISOString();

/**
 * Collection en mémoire générique. Copie défensive en entrée et en sortie :
 * aucun appelant ne peut muter l'état stocké sans passer par le repository.
 */
export class CollectionMemoire<T extends AvecId> {
  private readonly items = new Map<Id, T>();

  constructor(
    readonly nomEntite: string,
    private readonly prefixeId: string,
    initial: readonly T[] = [],
  ) {
    for (const i of initial) this.items.set(i.id, copie(i));
  }

  async trouverParId(id: Id): Promise<T | null> {
    const item = this.items.get(id);
    return item ? copie(item) : null;
  }

  async lister(filtre?: Filtre<T>, options?: OptionsListe<T>): Promise<T[]> {
    const res = [...this.items.values()].filter((i) => correspond(i, filtre));
    return trier(res, options).map(copie);
  }

  async compter(filtre?: Filtre<T>): Promise<number> {
    let n = 0;
    for (const i of this.items.values()) if (correspond(i, filtre)) n++;
    return n;
  }

  async trouverUn(predicat: (item: T) => boolean): Promise<T | null> {
    for (const i of this.items.values()) if (predicat(i)) return copie(i);
    return null;
  }

  /** Insère une entité ; `horodater` ajoute creeLe / modifieLe. */
  async inserer(donnees: Omit<T, "id">, horodater = true): Promise<T> {
    const extra = horodater ? { creeLe: maintenant(), modifieLe: maintenant() } : {};
    const item = { ...copie(donnees), ...extra, id: nouvelId(this.prefixeId) } as T;
    this.items.set(item.id, item);
    return copie(item);
  }

  async modifier(id: Id, modifications: Partial<T>, horodater = true): Promise<T> {
    const existant = this.items.get(id);
    if (!existant) throw new EntiteIntrouvableError(this.nomEntite, id);
    const maj = {
      ...existant,
      ...copie(modifications),
      id, // l'id n'est jamais modifiable
      ...(horodater ? { modifieLe: maintenant() } : {}),
    } as T;
    this.items.set(id, maj);
    return copie(maj);
  }

  async supprimer(id: Id): Promise<void> {
    if (!this.items.delete(id)) throw new EntiteIntrouvableError(this.nomEntite, id);
  }
}
