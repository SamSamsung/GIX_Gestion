"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Info, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  formaterCodeExigenceCdc,
  type ClauseCCTP,
  type ModificationCDC,
  type PhasePlanningCDC,
  type PrioriteExigenceCDC,
  type RubriqueExigenceCDC,
} from "@/domain";
import { clonerSignatairesParDefaut, type SignataireDocument } from "@/config/organisation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

/** Blocs d'édition partagés par les gabarits officiels (CDC, CCTP, fiche produit). */

export function uid(prefixe: string): string {
  return `${prefixe}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function AideRedaction({ texte }: { texte: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50/90 px-2.5 py-1.5 text-xs text-amber-950">
      <Info className="mt-0.5 size-3.5 shrink-0 text-amber-700" aria-hidden />
      <span>{texte}</span>
    </div>
  );
}

export function Rubrique({
  titre,
  action,
  children,
}: {
  titre: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5 rounded-lg border p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{titre}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export async function convertirEnJpegOptimise(fichier: File, maxCote = 1200): Promise<string> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossible de lire cette image."));
      el.src = url;
    });
    const ratio = Math.min(1, maxCote / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 800) * ratio));
    const h = Math.max(1, Math.round((img.naturalHeight || 600) * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas indisponible.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    let dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    if (dataUrl.length > 1_800_000) dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Bouton d'import d'image (convertie en JPEG optimisé) avec aperçu et retrait. */
export function ChampImage({
  dataUrl,
  nom,
  libelleAjout,
  disabled,
  maxCote,
  onChange,
}: {
  dataUrl: string | null;
  nom: string | null;
  libelleAjout: string;
  disabled?: boolean;
  maxCote?: number;
  onChange: (dataUrl: string | null, nom: string | null) => void;
}) {
  const ref = useRef<HTMLInputElement | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const gerer = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErreur(null);
    if (!f.type.startsWith("image/")) {
      setErreur("Sélectionnez une image PNG, JPEG ou WebP.");
      return;
    }
    try {
      const url = await convertirEnJpegOptimise(f, maxCote);
      if (url.length > 2_300_000) {
        setErreur("L’image reste trop volumineuse après compression.");
        return;
      }
      onChange(url, f.name);
    } catch {
      setErreur("Impossible de charger ce fichier image.");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={gerer} />
        <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => ref.current?.click()}>
          <ImagePlus className="size-3.5" aria-hidden />
          {dataUrl ? "Remplacer l’image" : libelleAjout}
        </Button>
        {dataUrl && (
          <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => onChange(null, null)}>
            Retirer
          </Button>
        )}
      </div>
      {erreur && <p className="text-xs text-rose-700">{erreur}</p>}
      {dataUrl && (
        <div className="flex items-center gap-3 rounded-md border bg-muted/20 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dataUrl} alt={nom ?? "Image jointe"} className="max-h-24 rounded border bg-white object-contain" />
          <span className="text-xs text-muted-foreground">{nom ?? "Image jointe"}</span>
        </div>
      )}
    </div>
  );
}

/** Liste de lignes à deux champs (sigles, termes…). */
export function ListeDeuxChamps<T extends { id: string }>({
  items,
  champs,
  placeholders,
  largeurPremier = "160px",
  libelleAjout,
  vide,
  disabled,
  creer,
  onChange,
}: {
  items: T[];
  champs: [keyof T & string, keyof T & string];
  placeholders: [string, string];
  largeurPremier?: string;
  libelleAjout: string;
  vide: string;
  disabled?: boolean;
  creer: () => T;
  onChange: (items: T[]) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{vide}</p>
      ) : (
        items.map((it, idx) => (
          <div key={it.id} className="grid gap-2" style={{ gridTemplateColumns: `${largeurPremier} 1fr auto` }}>
            {champs.map((c, ci) => (
              <Input
                key={c}
                aria-label={`${placeholders[ci]} ${idx + 1}`}
                placeholder={placeholders[ci]}
                value={String(it[c] ?? "")}
                disabled={disabled}
                onChange={(e) => onChange(items.map((x) => (x.id === it.id ? { ...x, [c]: e.target.value } : x)))}
              />
            ))}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled}
              aria-label={`Supprimer la ligne ${idx + 1}`}
              onClick={() => onChange(items.filter((x) => x.id !== it.id))}
            >
              <Trash2 className="size-4 text-muted-foreground" aria-hidden />
            </Button>
          </div>
        ))
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-fit"
        disabled={disabled}
        onClick={() => onChange([...items, creer()])}
      >
        <Plus className="size-3.5" aria-hidden /> {libelleAjout}
      </Button>
    </div>
  );
}

export function EditeurModifications({
  modifications,
  disabled,
  onChange,
}: {
  modifications: ModificationCDC[];
  disabled?: boolean;
  onChange: (m: ModificationCDC[]) => void;
}) {
  const maj = (id: string, patch: Partial<ModificationCDC>) =>
    onChange(modifications.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return (
    <div className="flex flex-col gap-2 pt-1">
      <div className="flex items-center justify-between gap-2">
        <Label>Modifications successives</Label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() =>
            onChange([...modifications, { id: uid("mod"), indiceDate: "", descriptif: "", partiesConcernees: "" }])
          }
        >
          <Plus className="size-3.5" aria-hidden /> Ajouter une ligne
        </Button>
      </div>
      {modifications.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucune révision renseignée (tableau laissé vierge).</p>
      ) : (
        modifications.map((m, idx) => (
          <div key={m.id} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_1fr_auto]">
            <Input
              aria-label={`Indice et date ${idx + 1}`}
              placeholder="Indice et date"
              value={m.indiceDate}
              disabled={disabled}
              onChange={(e) => maj(m.id, { indiceDate: e.target.value })}
            />
            <Input
              aria-label={`Descriptif ${idx + 1}`}
              placeholder="Descriptif des évolutions"
              value={m.descriptif}
              disabled={disabled}
              onChange={(e) => maj(m.id, { descriptif: e.target.value })}
            />
            <Input
              aria-label={`Parties concernées ${idx + 1}`}
              placeholder="Parties concernées"
              value={m.partiesConcernees}
              disabled={disabled}
              onChange={(e) => maj(m.id, { partiesConcernees: e.target.value })}
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled}
              aria-label="Supprimer cette modification"
              onClick={() => onChange(modifications.filter((x) => x.id !== m.id))}
            >
              <Trash2 className="size-4 text-muted-foreground" aria-hidden />
            </Button>
          </div>
        ))
      )}
    </div>
  );
}

/** Rubriques d'exigences (codes Exi_<Rubrique> i_j), identiques pour le CDC et le CCTP. */
export function EditeurRubriquesExigences({
  numeroSection,
  rubriques,
  disabled,
  onChange,
}: {
  numeroSection: number;
  rubriques: RubriqueExigenceCDC[];
  disabled?: boolean;
  onChange: (r: RubriqueExigenceCDC[]) => void;
}) {
  const majRub = (id: string, f: (r: RubriqueExigenceCDC) => RubriqueExigenceCDC) =>
    onChange(rubriques.map((r) => (r.id === id ? f(r) : r)));
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">Primordial (P) :</span> obligatoire ·{" "}
        <span className="font-medium text-foreground">Souhaitable (S) :</span> facultatif selon impact financier.
      </div>
      {rubriques.map((rub, ri) => (
        <div key={rub.id} className="flex flex-col gap-2.5 rounded-lg border bg-card p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="shrink-0">
              {numeroSection}.{ri + 1}
            </Badge>
            <Input
              className="flex-1 font-medium"
              aria-label={`Titre de la rubrique ${ri + 1}`}
              placeholder="Titre de la rubrique (ex. : Interface & ergonomie)"
              value={rub.titre}
              disabled={disabled}
              onChange={(e) => majRub(rub.id, (r) => ({ ...r, titre: e.target.value }))}
            />
            {rubriques.length > 1 && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={disabled}
                aria-label={`Supprimer la rubrique ${numeroSection}.${ri + 1}`}
                onClick={() => onChange(rubriques.filter((x) => x.id !== rub.id))}
              >
                <Trash2 className="size-4 text-muted-foreground" aria-hidden />
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-2 pl-1 sm:pl-3">
            {rub.exigences.map((ex, ei) => {
              const codeExi = formaterCodeExigenceCdc(rub.titre, ri, ei);
              const majExi = (patch: Partial<typeof ex>) =>
                majRub(rub.id, (r) => ({
                  ...r,
                  exigences: r.exigences.map((item) => (item.id === ex.id ? { ...item, ...patch } : item)),
                }));
              return (
                <div key={ex.id} className="grid gap-2 sm:grid-cols-[175px_1fr_auto] sm:items-start">
                  <div className="flex flex-col gap-1">
                    <span className="break-words font-mono text-[11px] font-medium text-muted-foreground">{codeExi}</span>
                    <Select
                      aria-label={`Priorité ${codeExi}`}
                      value={ex.priorite}
                      disabled={disabled}
                      onChange={(e) => majExi({ priorite: e.target.value as PrioriteExigenceCDC })}
                    >
                      <option value="P">(P) Primordial</option>
                      <option value="S">(S) Souhaitable</option>
                    </Select>
                  </div>
                  <Textarea
                    rows={2}
                    aria-label={`Description ${codeExi}`}
                    placeholder="Décrivez l'exigence attendue…"
                    value={ex.description}
                    disabled={disabled}
                    onChange={(e) => majExi({ description: e.target.value })}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={disabled}
                    aria-label={`Supprimer l'exigence ${ri + 1}_${ei + 1}`}
                    onClick={() =>
                      majRub(rub.id, (r) => ({ ...r, exigences: r.exigences.filter((item) => item.id !== ex.id) }))
                    }
                  >
                    <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                  </Button>
                </div>
              );
            })}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled}
              className="w-fit text-xs"
              onClick={() =>
                majRub(rub.id, (r) => ({
                  ...r,
                  exigences: [...r.exigences, { id: uid("exi"), priorite: "P", description: "" }],
                }))
              }
            >
              <Plus className="size-3.5" aria-hidden /> Ajouter une exigence dans {numeroSection}.{ri + 1}
            </Button>
          </div>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-fit"
        disabled={disabled}
        onClick={() =>
          onChange([
            ...rubriques,
            { id: uid("rub"), titre: "", exigences: [{ id: uid("exi"), priorite: "P", description: "" }] },
          ])
        }
      >
        <Plus className="size-3.5" aria-hidden /> Ajouter une rubrique
      </Button>
    </div>
  );
}

export function EditeurPhasesPlanning({
  phases,
  modele,
  disabled,
  onChange,
}: {
  phases: PhasePlanningCDC[];
  modele: readonly PhasePlanningCDC[];
  disabled?: boolean;
  onChange: (p: PhasePlanningCDC[]) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {phases.map((ph, idx) => (
        <div key={ph.id} className="grid gap-2 sm:grid-cols-[140px_1fr_auto]">
          <Input
            aria-label={`Titre phase ${idx + 1}`}
            placeholder="Phase I"
            value={ph.titre}
            disabled={disabled}
            onChange={(e) => onChange(phases.map((x) => (x.id === ph.id ? { ...x, titre: e.target.value } : x)))}
          />
          <Input
            aria-label={`Description phase ${idx + 1}`}
            placeholder="Contenu de la phase et jalons associés"
            value={ph.description}
            disabled={disabled}
            onChange={(e) =>
              onChange(phases.map((x) => (x.id === ph.id ? { ...x, description: e.target.value } : x)))
            }
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={disabled}
            aria-label={`Supprimer ${ph.titre || `phase ${idx + 1}`}`}
            onClick={() => onChange(phases.filter((x) => x.id !== ph.id))}
          >
            <Trash2 className="size-4 text-muted-foreground" aria-hidden />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() =>
            onChange([...phases, { id: uid("ph"), titre: `Phase ${phases.length + 1}`, description: "" }])
          }
        >
          <Plus className="size-3.5" aria-hidden /> Ajouter une phase
        </Button>
        {phases.length === 0 && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange(modele.map((p) => ({ ...p })))}
          >
            Modèle Phases I–IV
          </Button>
        )}
      </div>
    </div>
  );
}

export function EditeurSignataires({
  signataires,
  celluleId,
  disabled,
  onChange,
}: {
  signataires: SignataireDocument[];
  celluleId?: string;
  disabled?: boolean;
  onChange: (s: SignataireDocument[]) => void;
}) {
  const maj = (id: string, patch: Partial<SignataireDocument>) =>
    onChange(signataires.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return (
    <Rubrique
      titre="Signataires"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => onChange(clonerSignatairesParDefaut(celluleId))}
          >
            Réinitialiser par défaut
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || signataires.length >= 6}
            onClick={() =>
              onChange([
                ...signataires,
                { id: uid("sig"), lieuDate: "À ..............., le ..........", titre: "", nom: "", fonction: "" },
              ])
            }
          >
            <Plus className="size-3.5" aria-hidden /> Ajouter un signataire
          </Button>
        </div>
      }
    >
      <p className="text-xs text-muted-foreground">
        Pré-remplis avec les signataires par défaut et modifiables pour ce projet.
      </p>
      {signataires.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Aucun signataire personnalisé (les signataires par défaut seront appliqués à l’export).
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {signataires.map((sig, idx) => (
            <div key={sig.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Signataire {idx + 1}</span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={disabled}
                  aria-label={`Supprimer signataire ${idx + 1}`}
                  onClick={() => onChange(signataires.filter((x) => x.id !== sig.id))}
                >
                  <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                </Button>
              </div>
              <Input
                aria-label={`Lieu et date signataire ${idx + 1}`}
                placeholder="À ..............., le .........."
                value={sig.lieuDate}
                disabled={disabled}
                onChange={(e) => maj(sig.id, { lieuDate: e.target.value })}
              />
              <Input
                aria-label={`Titre signataire ${idx + 1}`}
                placeholder="Titre / qualité (facultatif)"
                value={sig.titre}
                disabled={disabled}
                onChange={(e) => maj(sig.id, { titre: e.target.value })}
              />
              <Input
                aria-label={`Nom signataire ${idx + 1}`}
                placeholder="Nom du signataire"
                value={sig.nom}
                disabled={disabled}
                onChange={(e) => maj(sig.id, { nom: e.target.value })}
              />
              <Textarea
                rows={2}
                aria-label={`Fonction signataire ${idx + 1}`}
                placeholder="Fonction (une ligne par niveau)"
                value={sig.fonction}
                disabled={disabled}
                onChange={(e) => maj(sig.id, { fonction: e.target.value })}
              />
            </div>
          ))}
        </div>
      )}
    </Rubrique>
  );
}

/** Clause modifiable : texte d'introduction + points (un par ligne), avec retour au texte standard. */
export function EditeurClause({
  libelle,
  clause,
  defaut,
  disabled,
  onChange,
  onSupprimer,
}: {
  libelle?: string;
  clause: ClauseCCTP;
  defaut?: ClauseCCTP;
  disabled?: boolean;
  onChange: (c: ClauseCCTP) => void;
  onSupprimer?: () => void;
}) {
  const modifiee = defaut && (defaut.texte !== clause.texte || defaut.points !== clause.points);
  return (
    <div className="flex flex-col gap-1.5 rounded-md border bg-card p-2.5">
      {(libelle || onSupprimer || modifiee) && (
        <div className="flex items-center justify-between gap-2">
          {libelle ? <span className="text-xs font-medium">{libelle}</span> : <span />}
          <div className="flex items-center gap-1">
            {modifiee && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={disabled}
                onClick={() => onChange({ ...defaut })}
              >
                <RotateCcw className="size-3" aria-hidden /> Texte standard
              </Button>
            )}
            {onSupprimer && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7"
                disabled={disabled}
                aria-label="Supprimer cette clause"
                onClick={onSupprimer}
              >
                <Trash2 className="size-3.5 text-muted-foreground" aria-hidden />
              </Button>
            )}
          </div>
        </div>
      )}
      <Textarea
        rows={2}
        aria-label={`${libelle ?? "Clause"} — texte`}
        value={clause.texte}
        disabled={disabled}
        onChange={(e) => onChange({ ...clause, texte: e.target.value })}
      />
      <Textarea
        rows={Math.min(6, Math.max(2, clause.points.split("\n").length))}
        aria-label={`${libelle ?? "Clause"} — points`}
        placeholder="Points à puces (un par ligne, facultatif)"
        className="text-xs"
        value={clause.points}
        disabled={disabled}
        onChange={(e) => onChange({ ...clause, points: e.target.value })}
      />
    </div>
  );
}
