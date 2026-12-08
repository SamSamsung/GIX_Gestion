"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Info, Plus, Save, Trash2 } from "lucide-react";
import {
  AIDES_REDACTION_CDC,
  PHASES_PLANNING_CDC_DEFAUT,
  formaterCodeExigenceCdc,
  type DonneesCDC,
  type PrioriteExigenceCDC,
} from "@/domain";
import { clonerSignatairesParDefaut, obtenirConfigCellule } from "@/config/organisation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

function uid(prefixe: string): string {
  return `${prefixe}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function AideRedaction({ texte }: { texte: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50/90 px-2.5 py-1.5 text-xs text-amber-950">
      <Info className="mt-0.5 size-3.5 shrink-0 text-amber-700" aria-hidden />
      <span>{texte}</span>
    </div>
  );
}

async function convertirEnJpegOptimise(fichier: File): Promise<string> {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossible de lire cette image."));
      el.src = url;
    });
    const maxCote = 1200;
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
    if (dataUrl.length > 1_800_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.7);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function EditeurCdc({
  cdc,
  statutAffiche,
  nomProjet,
  celluleId,
  onChange,
  onEnregistrer,
  enCours,
}: {
  cdc: DonneesCDC;
  statutAffiche: DonneesCDC["statut"];
  nomProjet: string;
  celluleId?: string;
  onChange: (next: DonneesCDC) => void;
  onEnregistrer: (statutForce?: "EN_COURS" | "FINALISE" | "NON_REQUIS") => void;
  enCours: boolean;
}) {
  const [erreurImage, setErreurImage] = useState<string | null>(null);
  const inputImageRef = useRef<HTMLInputElement | null>(null);
  const nonRequis = cdc.statut === "NON_REQUIS";
  const cfg = obtenirConfigCellule(celluleId);

  const gererUploadSchema = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setErreurImage(null);
    if (!f.type.startsWith("image/")) {
      setErreurImage("Sélectionnez une image PNG, JPEG ou WebP.");
      return;
    }
    try {
      const dataUrl = await convertirEnJpegOptimise(f);
      if (dataUrl.length > 2_300_000) {
        setErreurImage("L’image reste trop volumineuse après compression.");
        return;
      }
      onChange({
        ...cdc,
        annexeSchemaImageDataUrl: dataUrl,
        annexeSchemaImageNom: f.name,
      });
    } catch {
      setErreurImage("Impossible de charger ce fichier image.");
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Cahier des Charges (CDC)</CardTitle>
          <Badge variant={statutAffiche === "FINALISE" ? "success" : "outline"}>
            {statutAffiche === "NON_REQUIS"
              ? "Non requis"
              : statutAffiche === "FINALISE"
                ? "Finalisé"
                : statutAffiche === "EN_COURS"
                  ? "En cours"
                  : "Non démarré"}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Gabarit officiel {cfg.identite.nomMarque} — complétez chaque section pour générer le Cahier des Charges.
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-3">
          <span className="text-xs font-medium text-muted-foreground">Statut :</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={enCours}
            onClick={() => onEnregistrer("NON_REQUIS")}
          >
            Pas besoin de CDC
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={enCours}
            onClick={() => onEnregistrer("EN_COURS")}
          >
            En cours de rédaction
          </Button>
          <Button type="button" size="sm" disabled={enCours} onClick={() => onEnregistrer("FINALISE")}>
            Finaliser le CDC
          </Button>
        </div>

        {/* Couverture & 1. Objet */}
        <section className="flex flex-col gap-3 rounded-lg border p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Page de garde &amp; 1. Objet</h3>
            <span className="text-xs text-muted-foreground">Projet : {nomProjet}</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-objet">Objet du projet</Label>
            <AideRedaction texte={AIDES_REDACTION_CDC.objet} />
            <Textarea
              id="cdc-objet"
              rows={3}
              value={cdc.objet}
              onChange={(e) => onChange({ ...cdc, objet: e.target.value })}
              disabled={nonRequis}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_190px]">
            <div className="flex flex-col gap-1">
              <Label htmlFor="cdc-justif">Justification du besoin</Label>
              <Textarea
                id="cdc-justif"
                rows={2}
                value={cdc.justificationBesoin}
                onChange={(e) => onChange({ ...cdc, justificationBesoin: e.target.value })}
                disabled={nonRequis}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="cdc-annee">Année prévue de notification</Label>
              <Input
                id="cdc-annee"
                value={cdc.anneeNotificationMarche}
                placeholder="Ex. : 2027"
                onChange={(e) => onChange({ ...cdc, anneeNotificationMarche: e.target.value })}
                disabled={nonRequis}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <Label>Modifications successives</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={nonRequis}
                onClick={() =>
                  onChange({
                    ...cdc,
                    modifications: [
                      ...cdc.modifications,
                      { id: uid("mod"), indiceDate: "", descriptif: "", partiesConcernees: "" },
                    ],
                  })
                }
              >
                <Plus className="size-3.5" aria-hidden /> Ajouter une ligne
              </Button>
            </div>
            {cdc.modifications.length === 0 ? (
              <p className="text-xs text-muted-foreground">Aucune révision renseignée (tableau laissé vierge).</p>
            ) : (
              <div className="flex flex-col gap-2">
                {cdc.modifications.map((m, idx) => (
                  <div key={m.id} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_1fr_auto]">
                    <Input
                      aria-label={`Indice et date ${idx + 1}`}
                      placeholder="Indice et date"
                      value={m.indiceDate}
                      disabled={nonRequis}
                      onChange={(e) =>
                        onChange({
                          ...cdc,
                          modifications: cdc.modifications.map((x) =>
                            x.id === m.id ? { ...x, indiceDate: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <Input
                      aria-label={`Descriptif ${idx + 1}`}
                      placeholder="Descriptif des évolutions"
                      value={m.descriptif}
                      disabled={nonRequis}
                      onChange={(e) =>
                        onChange({
                          ...cdc,
                          modifications: cdc.modifications.map((x) =>
                            x.id === m.id ? { ...x, descriptif: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <Input
                      aria-label={`Parties concernées ${idx + 1}`}
                      placeholder="Parties concernées"
                      value={m.partiesConcernees}
                      disabled={nonRequis}
                      onChange={(e) =>
                        onChange({
                          ...cdc,
                          modifications: cdc.modifications.map((x) =>
                            x.id === m.id ? { ...x, partiesConcernees: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={nonRequis}
                      aria-label="Supprimer cette modification"
                      onClick={() =>
                        onChange({
                          ...cdc,
                          modifications: cdc.modifications.filter((x) => x.id !== m.id),
                        })
                      }
                    >
                      <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 2. Documents de référence */}
        <section className="flex flex-col gap-1.5 rounded-lg border p-3.5">
          <Label htmlFor="cdc-docs-ref" className="text-sm font-semibold">
            2. Principaux documents de référence
          </Label>
          <AideRedaction texte={AIDES_REDACTION_CDC.documentsReference} />
          <Textarea
            id="cdc-docs-ref"
            rows={3}
            placeholder="Un document par ligne (ex. : STB, note de cadrage, norme technique…)"
            value={cdc.documentsReference}
            onChange={(e) => onChange({ ...cdc, documentsReference: e.target.value })}
            disabled={nonRequis}
          />
        </section>

        {/* 3. Terminologie, sigles et abréviations */}
        <section className="flex flex-col gap-2.5 rounded-lg border p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">3. Terminologie, sigles et abréviations</h3>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={nonRequis}
              onClick={() =>
                onChange({
                  ...cdc,
                  sigles: [...cdc.sigles, { id: uid("sig"), sigle: "", signification: "" }],
                })
              }
            >
              <Plus className="size-3.5" aria-hidden /> Ajouter un sigle
            </Button>
          </div>
          {cdc.sigles.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun sigle saisi.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {cdc.sigles.map((s, idx) => (
                <div key={s.id} className="grid gap-2 sm:grid-cols-[160px_1fr_auto]">
                  <Input
                    aria-label={`Sigle ${idx + 1}`}
                    placeholder="Sigle"
                    value={s.sigle}
                    disabled={nonRequis}
                    onChange={(e) =>
                      onChange({
                        ...cdc,
                        sigles: cdc.sigles.map((x) => (x.id === s.id ? { ...x, sigle: e.target.value } : x)),
                      })
                    }
                  />
                  <Input
                    aria-label={`Signification ${idx + 1}`}
                    placeholder="Signification"
                    value={s.signification}
                    disabled={nonRequis}
                    onChange={(e) =>
                      onChange({
                        ...cdc,
                        sigles: cdc.sigles.map((x) =>
                          x.id === s.id ? { ...x, signification: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={nonRequis}
                    aria-label="Supprimer ce sigle"
                    onClick={() => onChange({ ...cdc, sigles: cdc.sigles.filter((x) => x.id !== s.id) })}
                  >
                    <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Contexte du besoin & 5. Correspondants */}
        <section className="flex flex-col gap-3 rounded-lg border p-3.5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cdc-contexte" className="text-sm font-semibold">
              4. Contexte du besoin
            </Label>
            <AideRedaction texte={AIDES_REDACTION_CDC.contexteBesoin} />
            <Textarea
              id="cdc-contexte"
              rows={3}
              value={cdc.contexteBesoin}
              onChange={(e) => onChange({ ...cdc, contexteBesoin: e.target.value })}
              disabled={nonRequis}
            />
          </div>

          <div className="flex flex-col gap-1.5 pt-1">
            <Label htmlFor="cdc-corresp" className="text-sm font-semibold">
              5. Correspondants
            </Label>
            <Textarea
              id="cdc-corresp"
              rows={3}
              placeholder="Interlocuteurs techniques, métier et suivi de marché…"
              value={cdc.correspondants}
              onChange={(e) => onChange({ ...cdc, correspondants: e.target.value })}
              disabled={nonRequis}
            />
          </div>
        </section>

        {/* 6. Exigences techniques */}
        <section className="flex flex-col gap-3 rounded-lg border p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">6. Exigences techniques</h3>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={nonRequis}
              onClick={() =>
                onChange({
                  ...cdc,
                  rubriquesExigences: [
                    ...cdc.rubriquesExigences,
                    {
                      id: uid("rub"),
                      titre: "",
                      exigences: [{ id: uid("exi"), priorite: "P", description: "" }],
                    },
                  ],
                })
              }
            >
              <Plus className="size-3.5" aria-hidden /> Ajouter une rubrique
            </Button>
          </div>

          <AideRedaction texte={AIDES_REDACTION_CDC.rubriquesExigences} />

          <div className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Primordial (P) :</span> obligatoire ·{" "}
            <span className="font-medium text-foreground">Souhaitable (S) :</span> facultatif selon impact financier.
          </div>

          <div className="flex flex-col gap-3">
            {cdc.rubriquesExigences.map((rub, ri) => (
              <div key={rub.id} className="flex flex-col gap-2.5 rounded-lg border bg-card p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="shrink-0">
                    6.{ri + 1}
                  </Badge>
                  <Input
                    className="flex-1 font-medium"
                    aria-label={`Titre de la rubrique ${ri + 1}`}
                    placeholder="Titre de la rubrique (ex. : Interface & ergonomie)"
                    value={rub.titre}
                    disabled={nonRequis}
                    onChange={(e) =>
                      onChange({
                        ...cdc,
                        rubriquesExigences: cdc.rubriquesExigences.map((x) =>
                          x.id === rub.id ? { ...x, titre: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  {cdc.rubriquesExigences.length > 1 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={nonRequis}
                      aria-label={`Supprimer la rubrique 6.${ri + 1}`}
                      onClick={() =>
                        onChange({
                          ...cdc,
                          rubriquesExigences: cdc.rubriquesExigences.filter((x) => x.id !== rub.id),
                        })
                      }
                    >
                      <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                    </Button>
                  )}
                </div>

                <div className="flex flex-col gap-2 pl-1 sm:pl-3">
                  {rub.exigences.map((ex, ei) => {
                    const codeExi = formaterCodeExigenceCdc(rub.titre, ri, ei);
                    return (
                    <div key={ex.id} className="grid gap-2 sm:grid-cols-[175px_1fr_auto] sm:items-start">
                      <div className="flex flex-col gap-1">
                        <span className="break-words font-mono text-[11px] font-medium text-muted-foreground">
                          {codeExi}
                        </span>
                        <Select
                          aria-label={`Priorité ${codeExi}`}
                          value={ex.priorite}
                          disabled={nonRequis}
                          onChange={(e) => {
                            const prio = e.target.value as PrioriteExigenceCDC;
                            onChange({
                              ...cdc,
                              rubriquesExigences: cdc.rubriquesExigences.map((r) =>
                                r.id === rub.id
                                  ? {
                                      ...r,
                                      exigences: r.exigences.map((item) =>
                                        item.id === ex.id ? { ...item, priorite: prio } : item,
                                      ),
                                    }
                                  : r,
                              ),
                            });
                          }}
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
                        disabled={nonRequis}
                        onChange={(e) =>
                          onChange({
                            ...cdc,
                            rubriquesExigences: cdc.rubriquesExigences.map((r) =>
                              r.id === rub.id
                                ? {
                                    ...r,
                                    exigences: r.exigences.map((item) =>
                                      item.id === ex.id ? { ...item, description: e.target.value } : item,
                                    ),
                                  }
                                : r,
                            ),
                          })
                        }
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={nonRequis}
                        aria-label={`Supprimer l'exigence ${ri + 1}_${ei + 1}`}
                        onClick={() =>
                          onChange({
                            ...cdc,
                            rubriquesExigences: cdc.rubriquesExigences.map((r) =>
                              r.id === rub.id
                                ? { ...r, exigences: r.exigences.filter((item) => item.id !== ex.id) }
                                : r,
                            ),
                          })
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
                    disabled={nonRequis}
                    className="w-fit text-xs"
                    onClick={() =>
                      onChange({
                        ...cdc,
                        rubriquesExigences: cdc.rubriquesExigences.map((r) =>
                          r.id === rub.id
                            ? {
                                ...r,
                                exigences: [...r.exigences, { id: uid("exi"), priorite: "P", description: "" }],
                              }
                            : r,
                        ),
                      })
                    }
                  >
                    <Plus className="size-3.5" aria-hidden /> Ajouter une exigence dans 6.{ri + 1}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 7. Annexes */}
        <section className="flex flex-col gap-4 rounded-lg border p-3.5">
          <h3 className="text-sm font-semibold">7. Annexes</h3>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="cdc-schema-desc">7.1. Annexe 1 : Schéma générique</Label>
              <div className="flex items-center gap-2">
                <input
                  ref={inputImageRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={gererUploadSchema}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={nonRequis}
                  onClick={() => inputImageRef.current?.click()}
                >
                  <ImagePlus className="size-3.5" aria-hidden />
                  {cdc.annexeSchemaImageDataUrl ? "Remplacer l’image" : "Ajouter un schéma"}
                </Button>
                {cdc.annexeSchemaImageDataUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={nonRequis}
                    onClick={() =>
                      onChange({
                        ...cdc,
                        annexeSchemaImageDataUrl: null,
                        annexeSchemaImageNom: null,
                      })
                    }
                  >
                    Retirer
                  </Button>
                )}
              </div>
            </div>
            {erreurImage && <p className="text-xs text-rose-700">{erreurImage}</p>}
            {cdc.annexeSchemaImageDataUrl && (
              <div className="flex items-center gap-3 rounded-md border bg-muted/20 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cdc.annexeSchemaImageDataUrl}
                  alt={cdc.annexeSchemaImageNom ?? "Schéma générique"}
                  className="max-h-24 rounded border bg-white object-contain"
                />
                <span className="text-xs text-muted-foreground">
                  {cdc.annexeSchemaImageNom ?? "Schéma joint"}
                </span>
              </div>
            )}
            <Textarea
              id="cdc-schema-desc"
              rows={2}
              placeholder="Légende ou précisions du schéma générique (facultatif)…"
              value={cdc.annexeSchemaDescription}
              onChange={(e) => onChange({ ...cdc, annexeSchemaDescription: e.target.value })}
              disabled={nonRequis}
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>7.2. Annexe 2 : Planning prévisionnel</Label>
              <div className="flex items-center gap-2">
                {cdc.annexePlanningPhases.length === 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={nonRequis}
                    onClick={() =>
                      onChange({
                        ...cdc,
                        annexePlanningPhases: PHASES_PLANNING_CDC_DEFAUT.map((p) => ({ ...p })),
                      })
                    }
                  >
                    Modèle Phases I–IV
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={nonRequis}
                  onClick={() =>
                    onChange({
                      ...cdc,
                      annexePlanningPhases: [
                        ...cdc.annexePlanningPhases,
                        { id: uid("ph"), titre: `Phase ${cdc.annexePlanningPhases.length + 1}`, description: "" },
                      ],
                    })
                  }
                >
                  <Plus className="size-3.5" aria-hidden /> Ajouter une phase
                </Button>
              </div>
            </div>

            {cdc.annexePlanningPhases.map((ph, idx) => (
              <div key={ph.id} className="grid gap-2 sm:grid-cols-[140px_1fr_auto]">
                <Input
                  aria-label={`Titre phase ${idx + 1}`}
                  placeholder="Phase I"
                  value={ph.titre}
                  disabled={nonRequis}
                  onChange={(e) =>
                    onChange({
                      ...cdc,
                      annexePlanningPhases: cdc.annexePlanningPhases.map((x) =>
                        x.id === ph.id ? { ...x, titre: e.target.value } : x,
                      ),
                    })
                  }
                />
                <Input
                  aria-label={`Description phase ${idx + 1}`}
                  placeholder="Contenu de la phase et jalons associés"
                  value={ph.description}
                  disabled={nonRequis}
                  onChange={(e) =>
                    onChange({
                      ...cdc,
                      annexePlanningPhases: cdc.annexePlanningPhases.map((x) =>
                        x.id === ph.id ? { ...x, description: e.target.value } : x,
                      ),
                    })
                  }
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={nonRequis}
                  aria-label={`Supprimer ${ph.titre || `phase ${idx + 1}`}`}
                  onClick={() =>
                    onChange({
                      ...cdc,
                      annexePlanningPhases: cdc.annexePlanningPhases.filter((x) => x.id !== ph.id),
                    })
                  }
                >
                  <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                </Button>
              </div>
            ))}
          </div>
        </section>

        {/* Signataires */}
        <section className="flex flex-col gap-3 rounded-lg border p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Signataires</h3>
              <p className="text-xs text-muted-foreground">
                Pré-remplis avec les signataires par défaut et modifiables pour ce projet.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={nonRequis}
                onClick={() =>
                  onChange({
                    ...cdc,
                    signataires: clonerSignatairesParDefaut(celluleId),
                  })
                }
              >
                Réinitialiser par défaut
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={nonRequis || (cdc.signataires?.length ?? 0) >= 6}
                onClick={() =>
                  onChange({
                    ...cdc,
                    signataires: [
                      ...(cdc.signataires ?? []),
                      {
                        id: uid("sig"),
                        lieuDate: "À ..............., le ..........",
                        titre: "",
                        nom: "",
                        fonction: "",
                      },
                    ],
                  })
                }
              >
                <Plus className="size-3.5" aria-hidden /> Ajouter un signataire
              </Button>
            </div>
          </div>

          {(cdc.signataires?.length ?? 0) === 0 ? (
            <p className="text-xs text-muted-foreground">
              Aucun signataire personnalisé (les signataires par défaut seront appliqués à l’export).
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {(cdc.signataires ?? []).map((sig, idx) => (
                <div key={sig.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Signataire {idx + 1}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      disabled={nonRequis}
                      aria-label={`Supprimer signataire ${idx + 1}`}
                      onClick={() =>
                        onChange({
                          ...cdc,
                          signataires: (cdc.signataires ?? []).filter((x) => x.id !== sig.id),
                        })
                      }
                    >
                      <Trash2 className="size-4 text-muted-foreground" aria-hidden />
                    </Button>
                  </div>
                  <Input
                    aria-label={`Lieu et date signataire ${idx + 1}`}
                    placeholder="À ..............., le .........."
                    value={sig.lieuDate}
                    disabled={nonRequis}
                    onChange={(e) =>
                      onChange({
                        ...cdc,
                        signataires: (cdc.signataires ?? []).map((x) =>
                          x.id === sig.id ? { ...x, lieuDate: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <Input
                    aria-label={`Titre signataire ${idx + 1}`}
                    placeholder="Titre / qualité (facultatif)"
                    value={sig.titre}
                    disabled={nonRequis}
                    onChange={(e) =>
                      onChange({
                        ...cdc,
                        signataires: (cdc.signataires ?? []).map((x) =>
                          x.id === sig.id ? { ...x, titre: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <Input
                    aria-label={`Nom signataire ${idx + 1}`}
                    placeholder="Nom du signataire"
                    value={sig.nom}
                    disabled={nonRequis}
                    onChange={(e) =>
                      onChange({
                        ...cdc,
                        signataires: (cdc.signataires ?? []).map((x) =>
                          x.id === sig.id ? { ...x, nom: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <Textarea
                    rows={2}
                    aria-label={`Fonction signataire ${idx + 1}`}
                    placeholder="Fonction (une ligne par niveau)"
                    value={sig.fonction}
                    disabled={nonRequis}
                    onChange={(e) =>
                      onChange({
                        ...cdc,
                        signataires: (cdc.signataires ?? []).map((x) =>
                          x.id === sig.id ? { ...x, fonction: e.target.value } : x,
                        ),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <Button type="button" disabled={enCours} onClick={() => onEnregistrer()} className="w-fit">
          <Save className="size-4" aria-hidden />
          {enCours ? "Enregistrement…" : "Enregistrer le CDC"}
        </Button>
      </CardContent>
    </Card>
  );
}
