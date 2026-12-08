"use client";

import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { ChevronDown, ChevronUp, ImagePlus, Plus, Save, Star, Trash2 } from "lucide-react";
import {
  AIDES_REDACTION_PE,
  CATEGORIES_EVALUATION,
  type ConfigurationPE,
  type CritereEvaluation,
  type DonneesProgrammeEssai,
  type EvolutionPE,
  type PhotoProduitPE,
  type SigleCDC,
} from "@/domain";
import { construireDocumentProgrammeEssai, type ContexteDocument } from "@/lib/documents/templates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { ApercuDocument } from "./apercu-document";
import { AideRedaction, ListeDeuxChamps, Rubrique, convertirEnJpegOptimise, uid } from "./blocs-edition";

export interface DonneesSavePE {
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  nomProduit: string;
  fabricant: string;
  referencesProduit: string;
  versionTestee: string;
  dateEssais: string;
  testeurs: string;
  evolutions: EvolutionPE[];
  photos: PhotoProduitPE[];
  destinatairesExternes: string;
  destinatairesInternes: string;
  referencesDoc: string;
  abreviations: SigleCDC[];
  contexteGeneral: string;
  descriptionMateriel: string;
  configurations: ConfigurationPE[];
  objectifGeneral: string;
  protocole: string;
  conditionsEssai: string;
  criteres: CritereEvaluation[];
  objectifsCalendaires: string;
  contraintesChronologiques: string;
  conventionPreuve: string;
  annexesTexte: string;
}

interface EditeurPeProps {
  projetId: string;
  contexteDoc: ContexteDocument;
  programmeInitial: DonneesProgrammeEssai;
  peutModifier: boolean;
  enCours: boolean;
  onEnregistrer: (donnees: DonneesSavePE) => void;
}

/**
 * Éditeur du Programme d'Évaluation (PE) calqué sur `PE_Modele_BOULANGIX.odt`
 * avec visualisation temps réel sticky et synchronisation des photos vers la FDP.
 */
export function EditeurPE({
  projetId,
  contexteDoc,
  programmeInitial,
  peutModifier,
  enCours,
  onEnregistrer,
}: EditeurPeProps) {
  const [auteur, setAuteur] = useState(programmeInitial.auteur || contexteDoc.suiveurNom || "");
  const [numeroDocument, setNumeroDocument] = useState(programmeInitial.numeroDocument);
  const [titreEvaluation, setTitreEvaluation] = useState(programmeInitial.titreEvaluation);
  const [nomProduit, setNomProduit] = useState(programmeInitial.nomProduit);
  const [fabricant, setFabricant] = useState(programmeInitial.fabricant);
  const [referencesProduit, setReferencesProduit] = useState(programmeInitial.referencesProduit);
  const [versionTestee, setVersionTestee] = useState(programmeInitial.versionTestee);
  const [dateEssais, setDateEssais] = useState(programmeInitial.dateEssais);
  const [testeurs, setTesteurs] = useState(programmeInitial.testeurs);

  const [evolutions, setEvolutions] = useState<EvolutionPE[]>(() => programmeInitial.evolutions ?? []);
  const [photos, setPhotos] = useState<PhotoProduitPE[]>(() => programmeInitial.photos ?? []);
  const [destinatairesExternes, setDestinatairesExternes] = useState(
    programmeInitial.destinatairesExternes ?? "",
  );
  const [destinatairesInternes, setDestinatairesInternes] = useState(
    programmeInitial.destinatairesInternes ?? "",
  );
  const [referencesDoc, setReferencesDoc] = useState(programmeInitial.referencesDoc ?? "");
  const [abreviations, setAbreviations] = useState<SigleCDC[]>(() => programmeInitial.abreviations ?? []);

  const [contexteGeneral, setContexteGeneral] = useState(programmeInitial.contexteGeneral);
  const [descriptionMateriel, setDescriptionMateriel] = useState(programmeInitial.descriptionMateriel);
  const [configurations, setConfigurations] = useState<ConfigurationPE[]>(
    () => programmeInitial.configurations ?? [],
  );

  const [objectifGeneral, setObjectifGeneral] = useState(programmeInitial.objectifGeneral);
  const [protocole, setProtocole] = useState(programmeInitial.protocole);
  const [conditionsEssai, setConditionsEssai] = useState(programmeInitial.conditionsEssai);
  const [criteres, setCriteres] = useState<CritereEvaluation[]>(() => programmeInitial.criteres ?? []);

  const [objectifsCalendaires, setObjectifsCalendaires] = useState(programmeInitial.objectifsCalendaires);
  const [contraintesChronologiques, setContraintesChronologiques] = useState(
    programmeInitial.contraintesChronologiques,
  );
  const [conventionPreuve, setConventionPreuve] = useState(programmeInitial.conventionPreuve);
  const [annexesTexte, setAnnexesTexte] = useState(programmeInitial.annexesTexte);

  const [detailsOuverts, setDetailsOuverts] = useState<Record<string, boolean>>({});
  const [erreurPhoto, setErreurPhoto] = useState<string | null>(null);
  const inputPhotosRef = useRef<HTMLInputElement>(null);

  const programmeCourant: DonneesProgrammeEssai = useMemo(
    () => ({
      ...programmeInitial,
      auteur,
      numeroDocument,
      titreEvaluation,
      nomProduit,
      fabricant,
      referencesProduit,
      versionTestee,
      dateEssais,
      testeurs,
      evolutions,
      photos,
      destinatairesExternes,
      destinatairesInternes,
      referencesDoc,
      abreviations,
      contexteGeneral,
      descriptionMateriel,
      configurations,
      objectifGeneral,
      protocole,
      conditionsEssai,
      criteres,
      objectifsCalendaires,
      contraintesChronologiques,
      conventionPreuve,
      annexesTexte,
    }),
    [
      programmeInitial,
      auteur,
      numeroDocument,
      titreEvaluation,
      nomProduit,
      fabricant,
      referencesProduit,
      versionTestee,
      dateEssais,
      testeurs,
      evolutions,
      photos,
      destinatairesExternes,
      destinatairesInternes,
      referencesDoc,
      abreviations,
      contexteGeneral,
      descriptionMateriel,
      configurations,
      objectifGeneral,
      protocole,
      conditionsEssai,
      criteres,
      objectifsCalendaires,
      contraintesChronologiques,
      conventionPreuve,
      annexesTexte,
    ],
  );

  const docPe = useMemo(
    () => construireDocumentProgrammeEssai(contexteDoc, programmeCourant),
    [contexteDoc, programmeCourant],
  );

  const chargerPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setErreurPhoto(null);

    if (photos.length + files.length > 6) {
      setErreurPhoto("Maximum 6 photos produit autorisées dans le Programme d'Évaluation.");
      return;
    }

    try {
      const ajoutees: PhotoProduitPE[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i]!;
        const dataUrl = await convertirEnJpegOptimise(f, 1100);
        ajoutees.push({
          id: uid("ph"),
          nom: f.name,
          dataUrl,
          legende: "",
          principale: photos.length === 0 && i === 0,
        });
      }
      setPhotos((prev) => [...prev, ...ajoutees]);
    } catch (err) {
      setErreurPhoto(err instanceof Error ? err.message : "Impossible de lire l'image.");
    }
  };

  const notesCelluleIds = useMemo(
    () => new Set(Object.keys(programmeInitial.evaluationCellule?.notes ?? {})),
    [programmeInitial.evaluationCellule],
  );

  const enregistrer = () => {
    onEnregistrer({
      auteur,
      numeroDocument,
      titreEvaluation,
      nomProduit,
      fabricant,
      referencesProduit,
      versionTestee,
      dateEssais,
      testeurs,
      evolutions,
      photos,
      destinatairesExternes,
      destinatairesInternes,
      referencesDoc,
      abreviations,
      contexteGeneral,
      descriptionMateriel,
      configurations,
      objectifGeneral,
      protocole,
      conditionsEssai,
      criteres,
      objectifsCalendaires,
      contraintesChronologiques,
      conventionPreuve,
      annexesTexte,
    });
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Programme d&apos;Évaluation (PE)</CardTitle>
          <p className="text-sm text-muted-foreground">
            Renseignez la fiche produit, les photos et les critères d&apos;évaluation répartis dans les 4 catégories
            (Installation, Ergonomie, Performance, Robustesse). L&apos;aperçu à droite se met à jour en direct.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* Identification et fiche produit */}
          <Rubrique titre="Page de garde et identification du matériel">
            <AideRedaction texte="Ces informations alimentent la couverture, la fiche matériel du PE et la Fiche Descriptive Produit (FDP)." />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1 sm:col-span-2">
                <Label htmlFor="pe-titre-eval">Intitulé de l&apos;évaluation</Label>
                <Input
                  id="pe-titre-eval"
                  value={titreEvaluation}
                  disabled={!peutModifier}
                  onChange={(e) => setTitreEvaluation(e.target.value)}
                  placeholder="Ex. Évaluation d'un poste collaborateur / matériel terrain"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-auteur">Auteur</Label>
                <Input
                  id="pe-auteur"
                  value={auteur}
                  disabled={!peutModifier}
                  onChange={(e) => setAuteur(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-num-doc">Numéro du document</Label>
                <Input
                  id="pe-num-doc"
                  value={numeroDocument}
                  disabled={!peutModifier}
                  onChange={(e) => setNumeroDocument(e.target.value)}
                  placeholder="001/26/CELLULE/D-001"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-produit">Nom du produit</Label>
                <Input
                  id="pe-produit"
                  value={nomProduit}
                  disabled={!peutModifier}
                  onChange={(e) => setNomProduit(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-fabricant">Fabricant / Fournisseur</Label>
                <Input
                  id="pe-fabricant"
                  value={fabricant}
                  disabled={!peutModifier}
                  onChange={(e) => setFabricant(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-refs-prod">Références</Label>
                <Input
                  id="pe-refs-prod"
                  value={referencesProduit}
                  disabled={!peutModifier}
                  onChange={(e) => setReferencesProduit(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-version">Version testée</Label>
                <Input
                  id="pe-version"
                  value={versionTestee}
                  disabled={!peutModifier}
                  onChange={(e) => setVersionTestee(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-date-essais">Date des essais</Label>
                <Input
                  id="pe-date-essais"
                  value={dateEssais}
                  disabled={!peutModifier}
                  onChange={(e) => setDateEssais(e.target.value)}
                  placeholder="jj / mm / aaaa"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-testeurs">Testeurs associés</Label>
                <Input
                  id="pe-testeurs"
                  value={testeurs}
                  disabled={!peutModifier}
                  onChange={(e) => setTesteurs(e.target.value)}
                />
              </div>
            </div>
          </Rubrique>

          {/* Galerie Photos du produit (alimente la FDP) */}
          <Rubrique
            titre="Photos du produit (alimente la Fiche Descriptive Produit)"
            action={
              peutModifier && (
                <>
                  <input
                    ref={inputPhotosRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={chargerPhotos}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={photos.length >= 6}
                    onClick={() => inputPhotosRef.current?.click()}
                  >
                    <ImagePlus className="size-3.5" aria-hidden /> Ajouter des photos ({photos.length}/6)
                  </Button>
                </>
              )
            }
          >
            <p className="text-xs text-muted-foreground">
              La photo définie comme <strong>Principale (FDP)</strong> alimente automatiquement l&apos;encart photo
              de la Fiche Descriptive Produit.
            </p>
            {erreurPhoto && <p className="text-xs text-rose-700">{erreurPhoto}</p>}
            {photos.length === 0 ? (
              <p className="text-xs italic text-muted-foreground">Aucune photo importée pour le moment.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {photos.map((ph, idx) => (
                  <div key={ph.id} className="flex flex-col gap-2 rounded-lg border bg-muted/20 p-2.5">
                    <div className="relative h-28 w-full overflow-hidden rounded bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ph.dataUrl} alt={ph.legende || ph.nom} className="h-full w-full object-contain" />
                      {ph.principale && (
                        <Badge variant="secondary" className="absolute top-1.5 left-1.5 gap-1 bg-sky-100 text-[10px] text-sky-900">
                          <Star className="size-2.5 fill-current" aria-hidden /> Principale (FDP)
                        </Badge>
                      )}
                    </div>
                    <Input
                      value={ph.legende}
                      disabled={!peutModifier}
                      aria-label={`Légende photo ${idx + 1}`}
                      placeholder="Légende de la photo…"
                      onChange={(e) =>
                        setPhotos((prev) => prev.map((x) => (x.id === ph.id ? { ...x, legende: e.target.value } : x)))
                      }
                    />
                    {peutModifier && (
                      <div className="flex items-center justify-between gap-2">
                        {!ph.principale ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setPhotos((prev) => prev.map((x) => ({ ...x, principale: x.id === ph.id })))
                            }
                          >
                            Définir pour la FDP
                          </Button>
                        ) : (
                          <span className="text-[11px] font-medium text-primary">Synchronisée avec la FDP</span>
                        )}
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Supprimer la photo ${idx + 1}`}
                          onClick={() =>
                            setPhotos((prev) => {
                              const next = prev.filter((x) => x.id !== ph.id);
                              if (next.length > 0 && !next.some((x) => x.principale)) {
                                next[0] = { ...next[0]!, principale: true };
                              }
                              return next;
                            })
                          }
                        >
                          <Trash2 className="size-4 text-rose-600" aria-hidden />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Rubrique>

          {/* 4 - Contexte & 5 - Description */}
          <Rubrique titre="Contexte général et description du matériel (sections 4 & 5)">
            <div className="flex flex-col gap-1">
              <Label htmlFor="pe-ctx">4 - Contexte général</Label>
              <AideRedaction texte={AIDES_REDACTION_PE.contexteGeneral} />
              <Textarea
                id="pe-ctx"
                value={contexteGeneral}
                disabled={!peutModifier}
                onChange={(e) => setContexteGeneral(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="pe-desc-mat">5 - Description du matériel (reprise dans la FDP)</Label>
              <AideRedaction texte={AIDES_REDACTION_PE.descriptionMateriel} />
              <Textarea
                id="pe-desc-mat"
                value={descriptionMateriel}
                disabled={!peutModifier}
                onChange={(e) => setDescriptionMateriel(e.target.value)}
              />
            </div>
          </Rubrique>

          {/* 6 - Programme détaillé des essais : 4 catégories fixes */}
          <Rubrique titre="6 - Programme détaillé des essais (4 catégories)">
            <AideRedaction texte={`${AIDES_REDACTION_PE.programmeEssais} ${AIDES_REDACTION_PE.criteres}`} />
            <div className="flex flex-col gap-1">
              <Label htmlFor="pe-obj-gen">Objectif général des essais</Label>
              <Textarea
                id="pe-obj-gen"
                value={objectifGeneral}
                disabled={!peutModifier}
                onChange={(e) => setObjectifGeneral(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-4">
              {CATEGORIES_EVALUATION.map((cat) => {
                const liste = criteres.filter((c) => c.categorie === cat.id);
                return (
                  <div key={cat.id} className="flex flex-col gap-2.5 rounded-lg border bg-slate-50/60 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{cat.titrePe}</p>
                        <p className="text-xs text-muted-foreground">{cat.description}</p>
                      </div>
                      {peutModifier && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setCriteres((prev) => [
                              ...prev,
                              {
                                id: uid("crit"),
                                categorie: cat.id,
                                intitule: "",
                                methodologie: "",
                                configuration: "",
                                mesures: "",
                                materielNecessaire: "",
                              },
                            ])
                          }
                        >
                          <Plus className="size-3.5" aria-hidden /> Ajouter un critère
                        </Button>
                      )}
                    </div>

                    {liste.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        Aucun critère défini pour {cat.libelle.toLowerCase()}.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {liste.map((crit, ci) => {
                          const ouvert = Boolean(detailsOuverts[crit.id]);
                          const noteCell = notesCelluleIds.has(crit.id);
                          return (
                            <div key={crit.id} className="rounded-md border bg-white p-2.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <Input
                                  value={crit.intitule}
                                  disabled={!peutModifier}
                                  aria-label={`Critère ${cat.libelle} ${ci + 1}`}
                                  placeholder={`Ex. critère pour ${cat.libelle.toLowerCase()}…`}
                                  className="min-w-[200px] flex-1"
                                  onChange={(e) =>
                                    setCriteres((prev) =>
                                      prev.map((x) => (x.id === crit.id ? { ...x, intitule: e.target.value } : x)),
                                    )
                                  }
                                />
                                {noteCell && (
                                  <Badge variant="secondary" className="bg-sky-100 text-[10px] text-sky-900">
                                    Noté cellule
                                  </Badge>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setDetailsOuverts((prev) => ({ ...prev, [crit.id]: !prev[crit.id] }))
                                  }
                                >
                                  Détails PE{" "}
                                  {ouvert ? (
                                    <ChevronUp className="size-3.5" aria-hidden />
                                  ) : (
                                    <ChevronDown className="size-3.5" aria-hidden />
                                  )}
                                </Button>
                                {peutModifier && (
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label={`Supprimer le critère ${crit.intitule || ci + 1}`}
                                    onClick={() => setCriteres((prev) => prev.filter((x) => x.id !== crit.id))}
                                  >
                                    <Trash2 className="size-4 text-rose-600" aria-hidden />
                                  </Button>
                                )}
                              </div>

                              {ouvert && (
                                <div className="mt-2.5 grid gap-2 border-t pt-2.5 sm:grid-cols-2">
                                  <Input
                                    value={crit.methodologie}
                                    disabled={!peutModifier}
                                    placeholder="Méthodologie / protocole"
                                    onChange={(e) =>
                                      setCriteres((prev) =>
                                        prev.map((x) => (x.id === crit.id ? { ...x, methodologie: e.target.value } : x)),
                                      )
                                    }
                                  />
                                  <Input
                                    value={crit.configuration}
                                    disabled={!peutModifier}
                                    placeholder="Configuration"
                                    onChange={(e) =>
                                      setCriteres((prev) =>
                                        prev.map((x) =>
                                          x.id === crit.id ? { ...x, configuration: e.target.value } : x,
                                        ),
                                      )
                                    }
                                  />
                                  <Input
                                    value={crit.mesures}
                                    disabled={!peutModifier}
                                    placeholder="Mesures / relevés"
                                    onChange={(e) =>
                                      setCriteres((prev) =>
                                        prev.map((x) => (x.id === crit.id ? { ...x, mesures: e.target.value } : x)),
                                      )
                                    }
                                  />
                                  <Input
                                    value={crit.materielNecessaire}
                                    disabled={!peutModifier}
                                    placeholder="Matériel nécessaire"
                                    onChange={(e) =>
                                      setCriteres((prev) =>
                                        prev.map((x) =>
                                          x.id === crit.id ? { ...x, materielNecessaire: e.target.value } : x,
                                        ),
                                      )
                                    }
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Rubrique>

          {/* Blocs complémentaires repliables (sections 1-3, configurations, sections 7-10) */}
          <details className="rounded-lg border p-3.5">
            <summary className="cursor-pointer text-sm font-semibold">
              Sections complémentaires du document (diffusion, abréviations, configurations, calendrier, annexes)
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              <AideRedaction texte={AIDES_REDACTION_PE.destinataires} />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="pe-dest-ext">1. Diffusion externe (une ligne par entité)</Label>
                  <Textarea
                    id="pe-dest-ext"
                    value={destinatairesExternes}
                    disabled={!peutModifier}
                    onChange={(e) => setDestinatairesExternes(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="pe-dest-int">1. Diffusion interne (une ligne par destinataire)</Label>
                  <Textarea
                    id="pe-dest-int"
                    value={destinatairesInternes}
                    disabled={!peutModifier}
                    onChange={(e) => setDestinatairesInternes(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-refs-doc">2. Documents de référence (un par ligne)</Label>
                <Textarea
                  id="pe-refs-doc"
                  value={referencesDoc}
                  disabled={!peutModifier}
                  onChange={(e) => setReferencesDoc(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>3. Abréviations</Label>
                <ListeDeuxChamps
                  items={abreviations}
                  champs={["sigle", "signification"]}
                  placeholders={["Sigle", "Signification"]}
                  largeurPremier="120px"
                  libelleAjout="Ajouter un sigle"
                  vide="Aucune abréviation ajoutée."
                  disabled={!peutModifier}
                  creer={() => ({ id: uid("abr"), sigle: "", signification: "" })}
                  onChange={setAbreviations}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label>Évolution du document</Label>
                  {peutModifier && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEvolutions((prev) => [...prev, { id: uid("ev"), edition: "", date: "", nature: "" }])
                      }
                    >
                      <Plus className="size-3.5" aria-hidden /> Ajouter une révision
                    </Button>
                  )}
                </div>
                {evolutions.map((ev, i) => (
                  <div key={ev.id || i} className="grid gap-2 sm:grid-cols-[5rem_8rem_1fr_auto]">
                    <Input
                      value={ev.edition}
                      disabled={!peutModifier}
                      placeholder="Édition"
                      onChange={(e) =>
                        setEvolutions((prev) => prev.map((x, idx) => (idx === i ? { ...x, edition: e.target.value } : x)))
                      }
                    />
                    <Input
                      value={ev.date}
                      disabled={!peutModifier}
                      placeholder="Date"
                      onChange={(e) =>
                        setEvolutions((prev) => prev.map((x, idx) => (idx === i ? { ...x, date: e.target.value } : x)))
                      }
                    />
                    <Input
                      value={ev.nature}
                      disabled={!peutModifier}
                      placeholder="Nature de la modification"
                      onChange={(e) =>
                        setEvolutions((prev) => prev.map((x, idx) => (idx === i ? { ...x, nature: e.target.value } : x)))
                      }
                    />
                    {peutModifier && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setEvolutions((prev) => prev.filter((_, idx) => idx !== i))}
                      >
                        <Trash2 className="size-4 text-rose-600" aria-hidden />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label>Configurations testées</Label>
                  {peutModifier && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setConfigurations((prev) => [
                          ...prev,
                          { id: uid("cfg"), numero: `CONF-0${prev.length + 1}`, produit: nomProduit, nom: "" },
                        ])
                      }
                    >
                      <Plus className="size-3.5" aria-hidden /> Ajouter une configuration
                    </Button>
                  )}
                </div>
                {configurations.map((cf, i) => (
                  <div key={cf.id || i} className="grid gap-2 sm:grid-cols-[7rem_1fr_1fr_auto]">
                    <Input
                      value={cf.numero}
                      disabled={!peutModifier}
                      placeholder="N°"
                      onChange={(e) =>
                        setConfigurations((prev) =>
                          prev.map((x, idx) => (idx === i ? { ...x, numero: e.target.value } : x)),
                        )
                      }
                    />
                    <Input
                      value={cf.produit}
                      disabled={!peutModifier}
                      placeholder="Produit"
                      onChange={(e) =>
                        setConfigurations((prev) =>
                          prev.map((x, idx) => (idx === i ? { ...x, produit: e.target.value } : x)),
                        )
                      }
                    />
                    <Input
                      value={cf.nom}
                      disabled={!peutModifier}
                      placeholder="Nom de la configuration"
                      onChange={(e) =>
                        setConfigurations((prev) => prev.map((x, idx) => (idx === i ? { ...x, nom: e.target.value } : x)))
                      }
                    />
                    {peutModifier && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setConfigurations((prev) => prev.filter((_, idx) => idx !== i))}
                      >
                        <Trash2 className="size-4 text-rose-600" aria-hidden />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="pe-proto">Protocole de test</Label>
                  <Textarea
                    id="pe-proto"
                    value={protocole}
                    disabled={!peutModifier}
                    onChange={(e) => setProtocole(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="pe-cond">Conditions matérielles</Label>
                  <Textarea
                    id="pe-cond"
                    value={conditionsEssai}
                    disabled={!peutModifier}
                    onChange={(e) => setConditionsEssai(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-cal">7. Objectifs calendaires</Label>
                <AideRedaction texte={AIDES_REDACTION_PE.objectifsCalendaires} />
                <Textarea
                  id="pe-cal"
                  value={objectifsCalendaires}
                  disabled={!peutModifier}
                  onChange={(e) => setObjectifsCalendaires(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-contr">8. Contraintes chronologiques des essais (reprises dans la FDP)</Label>
                <AideRedaction texte={AIDES_REDACTION_PE.contraintesChronologiques} />
                <Textarea
                  id="pe-contr"
                  value={contraintesChronologiques}
                  disabled={!peutModifier}
                  onChange={(e) => setContraintesChronologiques(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-conv">9. Convention de preuve entre les 2 parties</Label>
                <AideRedaction texte={AIDES_REDACTION_PE.conventionPreuve} />
                <Textarea
                  id="pe-conv"
                  value={conventionPreuve}
                  disabled={!peutModifier}
                  onChange={(e) => setConventionPreuve(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="pe-ann">10. Annexes</Label>
                <Textarea
                  id="pe-ann"
                  value={annexesTexte}
                  disabled={!peutModifier}
                  onChange={(e) => setAnnexesTexte(e.target.value)}
                />
              </div>
            </div>
          </details>

          {peutModifier && (
            <Button type="button" disabled={enCours} className="w-fit" onClick={enregistrer}>
              <Save className="size-4" aria-hidden /> Enregistrer le Programme d&apos;Évaluation
            </Button>
          )}
        </CardContent>
      </Card>

      <ApercuDocument document={docPe} urlEnregistreBase={`/api/projets/${projetId}/documents/PROGRAMME_ESSAI`} />
    </div>
  );
}
