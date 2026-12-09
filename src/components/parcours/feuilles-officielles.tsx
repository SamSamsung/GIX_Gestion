"use client";

import { Star, StarHalf } from "lucide-react";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import { entreesSommaire } from "@/lib/documents/contractuel";
import type {
  BlocCCAP,
  BlocContractuel,
  DonneesDocumentCCAP,
  DonneesDocumentContractuel,
  DonneesDocumentFDP,
  DonneesDocumentFE,
  DonneesDocumentPE,
  DonneesDocumentRE,
  SegmentCCAP,
} from "@/lib/documents/types";
import { formaterNoteRE, symboleComparatif } from "@/lib/documents/rapport-evaluation";
import { cn } from "@/lib/utils";
import { PyramideRadar } from "./pyramide-radar";

function Bloc({ bloc }: { bloc: BlocContractuel }) {
  switch (bloc.type) {
    case "paragraphe":
      return <p className="whitespace-pre-line">{bloc.texte || "—"}</p>;
    case "intertitre":
      return <p className="mt-1 font-bold">{bloc.texte}</p>;
    case "puces":
      return (
        <ul className="list-disc space-y-0.5 pl-5">
          {bloc.elements.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      );
    case "libelle":
      return (
        <p className={cn(bloc.retrait && "pl-4")}>
          {bloc.puce && "• "}
          <span className="font-semibold">{bloc.libelle} :</span> <span className="whitespace-pre-line">{bloc.texte}</span>
        </p>
      );
    case "exigence":
      return (
        <div className="pl-4">
          <p className="font-semibold">
            {bloc.code} : ({bloc.priorite})
          </p>
          <p className="whitespace-pre-line pl-3">{bloc.description}</p>
        </div>
      );
    case "tableau": {
      const lignes = [...bloc.lignes];
      while (lignes.length < (bloc.lignesMin ?? 0)) lignes.push(bloc.entetes.map(() => ""));
      return (
        <table className="w-full border-collapse border border-slate-800 text-[11px]">
          <thead>
            <tr>
              {bloc.entetes.map((h, i) => (
                <th
                  key={i}
                  className="border border-slate-800 px-2 py-1 text-left font-bold"
                  style={{ width: `${(bloc.largeurs[i] ?? 0) * 100}%` }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, ri) => (
              <tr key={ri}>
                {l.map((c, ci) => (
                  <td key={ci} className="h-5 border border-slate-800 px-2 py-1 align-top">
                    {c || " "}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case "image":
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={bloc.dataUrl} alt={bloc.alt} className="mx-auto mt-1 max-h-64 rounded border object-contain" />;
  }
}

/** Aperçu fidèle des documents contractuels génériques (CCTP…) : couverture, sommaire, sections, signataires. */
export function FeuilleContractuelleOfficielle({
  doc,
  celluleId,
}: {
  doc: DonneesDocumentContractuel;
  celluleId?: string;
}) {
  const cfg = obtenirConfigCellule(celluleId);
  const modRows = [...doc.modifications];
  while (modRows.length < 3) modRows.push({ indiceDate: "", descriptif: "", partiesConcernees: "" });
  const signataires = doc.signataires.length > 0 ? doc.signataires : cfg.signatairesParDefaut;
  const sommaire = entreesSommaire(doc);

  return (
    <div className="flex flex-col gap-5 overflow-hidden rounded-lg border border-slate-300 bg-white p-5 text-xs text-slate-900 shadow-xs">
      <div className="border border-[#ff420e] py-1 text-center text-sm font-bold tracking-wider text-[#c9211e]">
        {cfg.identite.mentionDiffusion}
      </div>

      <div className="grid grid-cols-2 border border-slate-800">
        <div className="flex items-center justify-center gap-3 border-r border-slate-800 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.logoCelluleWeb} alt={cfg.images.logoCelluleAlt} className="size-16 object-contain" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.logoEntiteWeb} alt={cfg.images.logoEntiteAlt} className="size-16 object-contain" />
        </div>
        <div className="flex items-center justify-end p-3 text-sm font-bold">{cfg.identite.entite}</div>
      </div>

      <div data-section="objet" className="border border-slate-800 px-4 py-5 text-center">
        <p className="text-sm font-bold uppercase">{doc.intitule}</p>
        <p className="mt-2 text-sm font-bold">{doc.nomProjet.trim() || "NOM DU PROJET"}</p>
      </div>

      <div className="divide-y divide-slate-800 border border-slate-800">
        <div className="p-2.5">
          <p className="font-semibold">Objet :</p>
          <p className="mt-0.5 whitespace-pre-line">{doc.objet || "—"}</p>
        </div>
        <div className="p-2.5">
          <p className="font-semibold">Justification du besoin :</p>
          <p className="mt-0.5 whitespace-pre-line">{doc.justificationBesoin || "—"}</p>
        </div>
        <div className="p-2.5">
          <span className="font-semibold">Année prévue pour la notification du marché : </span>
          <span>{doc.anneeNotificationMarche || "—"}</span>
        </div>
      </div>

      <table className="w-full border-collapse border border-slate-800 text-[11px]">
        <thead>
          <tr>
            <th colSpan={3} className="border border-slate-800 px-2 py-1 text-left font-bold">
              Modifications successives
            </th>
          </tr>
          <tr>
            <th className="border border-slate-800 px-2 py-1 text-left font-semibold">Indice et date</th>
            <th className="border border-slate-800 px-2 py-1 text-left font-semibold">Descriptif des évolutions</th>
            <th className="border border-slate-800 px-2 py-1 text-left font-semibold">Parties concernées</th>
          </tr>
        </thead>
        <tbody>
          {modRows.map((m, idx) => (
            <tr key={idx}>
              <td className="h-5 border border-slate-800 px-2 py-1">{m.indiceDate || " "}</td>
              <td className="border border-slate-800 px-2 py-1">{m.descriptif || " "}</td>
              <td className="border border-slate-800 px-2 py-1">{m.partiesConcernees || " "}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border-t pt-4">
        <p className="mb-2 text-sm font-bold text-[#006699]">Table des matières</p>
        <ul className="flex flex-col gap-0.5 text-[11px]">
          {sommaire.map((e) => (
            <li key={e.numero} className={e.niveau === 1 ? "font-semibold" : "pl-4 text-slate-700"}>
              {e.numero} {e.titre}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-3.5 border-t pt-4">
        {doc.sections.map((sec, si) => (
          <section key={si} data-section={`s${si + 1}`} className="flex flex-col gap-1.5">
            <h4 className="text-xs font-bold uppercase tracking-wide text-[#006699]">
              {si + 1}. {sec.titre}
            </h4>
            {sec.blocs.map((b, bi) => (
              <Bloc key={bi} bloc={b} />
            ))}
            {sec.sousSections?.map((ss, ssi) => (
              <div key={ssi} className="mt-1 flex flex-col gap-1">
                <p className="font-bold">
                  {si + 1}.{ssi + 1}. {ss.titre}
                </p>
                {ss.blocs.map((b, bi) => (
                  <Bloc key={bi} bloc={b} />
                ))}
              </div>
            ))}
          </section>
        ))}

        <section data-section="signataires" className="border-t pt-3">
          <p className="mb-3 font-bold">{doc.mentionApprobation}</p>
          <div
            className={cn(
              "grid gap-4 text-center text-[11px]",
              signataires.length === 1 ? "grid-cols-1" : signataires.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3",
            )}
          >
            {signataires.map((sig, idx) => {
              const fonctions = sig.fonction
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean);
              return (
                <div key={idx} className="flex flex-col gap-0.5">
                  <p>{sig.lieuDate || " "}</p>
                  {sig.titre.trim() && <p className="mt-2">{sig.titre.trim()}</p>}
                  {sig.nom.trim() && (
                    <p className={cn(!sig.titre.trim() && "mt-2", (sig.titre.trim() || fonctions.length > 0) && "font-bold")}>
                      {sig.nom.trim()}
                    </p>
                  )}
                  {fonctions.map((f, fi) => (
                    <p key={fi}>{f}</p>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="flex items-center justify-between border-t pt-2 text-[10px] text-slate-500">
        <span>{doc.piedDePage ?? cfg.identite.piedDePageCellule}</span>
        <span>Document officiel · {cfg.identite.mentionDiffusion}</span>
      </footer>
    </div>
  );
}

const FDP = CONFIG_ORGANISATION.fdp;

function Etoiles({ note }: { note: number | null }) {
  if (note === null) return <span className="text-slate-400">—</span>;
  const pleines = Math.floor(note);
  const demi = note - pleines >= 0.5;
  return (
    <span className="inline-flex items-center text-amber-500" aria-label={`${note} sur 5`}>
      {Array.from({ length: 5 }, (_, i) =>
        i < pleines ? (
          <Star key={i} className="size-3 fill-current" aria-hidden />
        ) : i === pleines && demi ? (
          <StarHalf key={i} className="size-3 fill-current" aria-hidden />
        ) : (
          <Star key={i} className="size-3 text-amber-300" aria-hidden />
        ),
      )}
    </span>
  );
}

function Cadre({
  titre,
  icone,
  fond,
  couleurTitre,
  className,
  children,
}: {
  titre: string;
  icone?: keyof typeof FDP.icones;
  fond?: string;
  couleurTitre?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1 border p-1.5", className)} style={{ borderColor: FDP.couleurs.bordure, background: fond }}>
      <p className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: couleurTitre ?? FDP.couleurs.bandeau }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {icone && <img src={FDP.icones[icone].web} alt="" className="size-3.5" />}
        {titre}
      </p>
      <div className="text-[10px] leading-snug">{children}</div>
    </div>
  );
}

function Liste({ items, aide }: { items: string[]; aide?: string }) {
  if (items.length === 0) return <p className="italic text-slate-400">{aide ?? "—"}</p>;
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((x, i) => (
        <li key={i}>- {x}</li>
      ))}
    </ul>
  );
}

function Champ({ l, v }: { l: string; v: string }) {
  return (
    <p>
      <span className="font-semibold">{l} :</span> {v}
    </p>
  );
}

/** Aperçu de la Fiche Descriptive Produit (une page, cadres colorés du gabarit officiel). */
export function FeuilleFdpOfficielle({ fdp }: { fdp: DonneesDocumentFDP }) {
  const statut = FDP.statuts[fdp.statut];
  const aides = FDP.aidesRedaction;
  const id = fdp.identification;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border bg-white p-3 text-slate-900 shadow-xs">
      <div data-section="avancement identification" className="grid grid-cols-[1fr_120px] gap-1.5">
        <div className="flex flex-col gap-1">
          <div className="py-1.5 text-center text-sm font-bold text-white" style={{ background: FDP.couleurs.bandeau }}>
            {FDP.titre}
          </div>
          <div className="border p-1.5 text-[10px]" style={{ borderColor: FDP.couleurs.bordure, background: FDP.couleurs.identification }}>
            <p className="mb-1 font-bold uppercase" style={{ color: FDP.couleurs.bandeau }}>
              1. Identification
            </p>
            <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-1">
              <Champ l="Nom du matériel" v={id.nomMateriel} />
              <Champ l="Référence" v={id.reference} />
              <Champ l="Version" v={id.version} />
              <div className="row-span-2 flex flex-col items-center justify-center bg-white/60 p-1 text-center">
                <span className="font-bold" style={{ color: FDP.couleurs.bandeau }}>
                  STATUT
                </span>
                <span className="mt-0.5 inline-flex items-center gap-1 font-semibold" style={{ color: statut.couleur }}>
                  <span className="inline-block size-2 rounded-full" style={{ background: statut.couleur }} />
                  {statut.libelle}
                </span>
              </div>
              <div className="col-span-2">
                <Champ l="Catégorie" v={id.categorie} />
              </div>
              <Champ l="N° de rapport" v={id.numeroRapport} />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-center border text-center text-[10px] text-slate-400" style={{ borderColor: FDP.couleurs.bandeau }}>
          {fdp.photoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={fdp.photoDataUrl} alt="Photo du produit" className="max-h-28 object-contain" />
          ) : (
            "PHOTO DU PRODUIT"
          )}
        </div>
      </div>

      <div data-section="fabricant description" className="grid grid-cols-3 gap-1.5">
        <Cadre titre="2. Fabricant" icone="fabricant">
          <Champ l="Nom" v={fdp.fabricant.nom} />
          <Champ l="Pays" v={fdp.fabricant.pays} />
          <Champ l="Site internet" v={fdp.fabricant.site} />
          <Champ l="Garantie" v={fdp.fabricant.garantie} />
          <Champ l="Support technique" v={fdp.fabricant.support} />
        </Cadre>
        <Cadre titre="3. Point de contact" icone="contact">
          <Champ l="Distributeur" v={fdp.contact.distributeur} />
          <Champ l="Site internet" v={fdp.contact.site} />
          <Champ l="Nom" v={fdp.contact.nom} />
          <Champ l="Fonction" v={fdp.contact.fonction} />
          <Champ l="TPH" v={fdp.contact.telephone} />
          <Champ l="E-mail" v={fdp.contact.email} />
        </Cadre>
        <Cadre titre="4. Domaines">
          <Liste items={fdp.domaines} />
        </Cadre>
      </div>

      <Cadre titre="5. Présentation" icone="presentation" fond={FDP.couleurs.presentation}>
        <p className={cn("whitespace-pre-line", !fdp.presentation && "italic text-slate-400")}>
          {fdp.presentation || aides.presentation}
        </p>
      </Cadre>

      <div className="grid grid-cols-[1fr_1.8fr] gap-1.5">
        <Cadre titre="6. Caractéristiques techniques" icone="caracteristiques">
          <Liste items={fdp.caracteristiques} aide={aides.caracteristiques} />
        </Cadre>
        <div data-section="evaluation" className="flex flex-col gap-1.5">
          <Cadre titre="7. Résultats de l’évaluation" icone="resultats">
            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr>
                  {["Critère", "Évaluation", "Commentaire"].map((h) => (
                    <th key={h} className="border border-slate-400 px-1 py-0.5 text-left">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fdp.evaluations.map((e) => (
                  <tr key={e.critere}>
                    <td className="border border-slate-400 px-1 py-0.5 uppercase">{e.critere}</td>
                    <td className="border border-slate-400 px-1 py-0.5 text-center">
                      <Etoiles note={e.note} />
                    </td>
                    <td className="border border-slate-400 px-1 py-0.5">{e.commentaire}</td>
                  </tr>
                ))}
                <tr>
                  <td className="border border-slate-400 px-1 py-0.5">PRIX</td>
                  <td className="border border-slate-400 px-1 py-0.5 text-center font-bold">{fdp.prix.montant || "—"}</td>
                  <td className="border border-slate-400 px-1 py-0.5">{fdp.prix.commentaire}</td>
                </tr>
              </tbody>
            </table>
          </Cadre>
          <div data-section="bilan" className="grid grid-cols-2 gap-1.5">
            <Cadre titre="8. Points forts" icone="pointsForts" fond={FDP.couleurs.pointsForts} couleurTitre={FDP.couleurs.pointsFortsTitre}>
              <Liste items={fdp.pointsForts} aide={aides.pointsForts} />
            </Cadre>
            <Cadre titre="9. Limites" icone="limites" fond={FDP.couleurs.limites} couleurTitre={FDP.couleurs.limitesTitre}>
              <Liste items={fdp.limites} aide={aides.limites} />
            </Cadre>
          </div>
        </div>
      </div>

      <div data-section="retours" className="grid grid-cols-3 gap-1.5">
        <Cadre titre="10. Conditions d’emploi">
          <Liste items={fdp.conditionsEmploi} aide={aides.conditionsEmploi} />
        </Cadre>
        <Cadre
          titre="11. Retour d’expérience des opérateurs"
          fond={FDP.couleurs.retourOperateurs}
          couleurTitre={FDP.couleurs.retourOperateursTitre}
        >
          <p className={cn("whitespace-pre-line", !fdp.retourOperateurs && "italic text-slate-400")}>
            {fdp.retourOperateurs || aides.retourOperateurs}
          </p>
        </Cadre>
        <Cadre titre="12. Avis cellule" fond={FDP.couleurs.avisCellule} couleurTitre={FDP.couleurs.avisCelluleTitre}>
          <p className={cn("whitespace-pre-line", !fdp.avisCellule && "italic text-slate-400")}>
            {fdp.avisCellule || aides.avisCellule}
          </p>
        </Cadre>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-2 py-1.5 text-[10px] text-white" style={{ background: FDP.couleurs.bandeau }}>
        <span className="font-bold">13. DOCUMENTS ASSOCIÉS</span>
        <span>{fdp.documents.noticeUtilisateur ? "☒" : "☐"} Notice utilisateur</span>
        <span>{fdp.documents.rapportEssais ? "☒" : "☐"} Rapport d’essais</span>
        <span>
          {fdp.documents.autres.length > 0 ? "☒" : "☐"} Autres{fdp.documents.autres.length > 0 ? ` : ${fdp.documents.autres.join(", ")}` : ""}
        </span>
      </div>
      <p className="text-right text-[9px] italic text-slate-500">Mise à jour automatique le {fdp.misAJourLe}</p>
    </div>
  );
}

function EntetePagePe({ texte, color }: { texte: string; color: string }) {
  return (
    <p className="mb-7 text-center text-[11px] italic" style={{ color }}>
      {texte}
    </p>
  );
}

function PiedPagePe({ num, totalPages, mention, color }: { num: number; totalPages: number; mention: string; color: string }) {
  return (
    <div className="mt-10 grid grid-cols-3 items-center pt-4 text-[11px]">
      <span />
      <span className="text-center font-normal" style={{ color }}>
        {mention}
      </span>
      <span className="text-right text-black">
        {num}/{totalPages}
      </span>
    </div>
  );
}

function TitreSectionPe({ texte, color }: { texte: string; color: string }) {
  return (
    <h4 className="mt-4 mb-2 text-[15px] font-bold" style={{ color }}>
      {texte}
    </h4>
  );
}

/** Pages 1 à 3 communes au PE et au RE : couverture, évolution du document, produit & fiche matériel. */
function PagesLiminairesEvaluation({
  titreDocument,
  auteur,
  numeroDocument,
  titreEvaluation,
  evolutions,
  nomProduit,
  photos,
  metaRows,
  totalPages,
  celluleId,
}: {
  titreDocument: string;
  auteur: string;
  numeroDocument: string;
  titreEvaluation: string;
  evolutions: { edition: string; date: string; nature: string }[];
  nomProduit: string;
  photos: { dataUrl: string; nom: string; legende: string }[];
  metaRows: { label: string; valeur: string; placeholder: string }[];
  totalPages: number;
  celluleId?: string;
}) {
  const cfg = obtenirConfigCellule(celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const etiquette = cPe.couvertureEtiquettes;
  const evolRows = [...evolutions];
  while (evolRows.length < 6) evolRows.push({ edition: "", date: "", nature: "" });
  return (
    <>
        {/* Page 1 : Couverture (Tableau8 encadré finement sans en-tête ni pied de page) */}
        <div data-section="garde" className="border border-slate-300 bg-white px-10 py-9 shadow-xs">
          <table className="w-full border-collapse border border-slate-400">
            <tbody>
              <tr>
                <td className="w-[35%] border border-slate-400 p-4 text-center align-middle">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cfg.images.logoCelluleWeb} alt={cfg.images.logoCelluleAlt} className="mx-auto h-28 w-28 object-contain" />
                </td>
                <td className="border border-slate-400 p-4 text-right align-middle text-black">
                  <p className="text-[13px] font-bold">{cfg.identite.entite}</p>
                  <p className="mt-2 text-[22px] font-bold leading-tight">{titreDocument}</p>
                  <p className="mt-2 text-[12.5px] font-bold">Auteur : {auteur || "—"}</p>
                </td>
              </tr>
              <tr>
                <td className="border border-slate-400 px-4 py-3 align-middle">
                  <div className="flex items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={cfg.images.logoEntiteWeb} alt={cfg.images.logoEntiteAlt} className="h-7 w-7 object-contain" />
                    <span className="text-[11px] italic text-black">{cfg.identite.slogan}</span>
                  </div>
                </td>
                <td className="border border-slate-400 px-4 py-3 text-right align-middle text-[12px] font-bold text-black">
                  <p>{cfg.identite.documentCellule}</p>
                  <p className="mt-1">N° {numeroDocument || "AAAAMMJJ_RE_NOM"}</p>
                  <p className="mt-1">{cfg.identite.sigleCellule}</p>
                </td>
              </tr>
              <tr>
                <td colSpan={2} className="border border-slate-400 px-4 py-3.5 text-left text-[14px] font-bold text-black">
                  {titreEvaluation}
                </td>
              </tr>
              <tr>
                <td colSpan={2} className="border border-slate-400 p-0">
                  {/* Tableau8.A8 : bloc visuel #5983b0 avec triangle et rectangle #355269 + collage + logo rond central */}
                  <div
                    className="relative flex min-h-[370px] w-full items-center justify-center overflow-hidden px-12 py-7"
                    style={{ backgroundColor: cPe.couleurs.accent }}
                  >
                    {/* Forme 2 : triangle rectangle flush en haut à droite (#355269) */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute right-0 top-0 h-[155px] w-[48%]"
                    >
                      <polygon points="0,0 100,0 100,100" fill={cPe.couleurs.bandeau} />
                    </svg>
                    {/* Forme 3 : rectangle flush en bas à gauche (#355269) */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-0 left-0 h-[135px] w-[53%]"
                      style={{ backgroundColor: cPe.couleurs.bandeau }}
                    />
                    <div className="relative z-10 w-[82%] max-w-[440px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cfg.images.peCouvertureWeb}
                        alt=""
                        className="block h-[290px] w-full object-cover"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cfg.images.logoCelluleWeb}
                        alt={cfg.images.logoCelluleAlt}
                        className="pointer-events-none absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 object-contain"
                      />
                      <span className="pointer-events-none absolute left-4 top-5 text-[11px] font-bold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                        {etiquette[0]}
                      </span>
                      <span className="pointer-events-none absolute right-4 top-8 text-[11px] font-bold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                        {etiquette[1]}
                      </span>
                      <span className="pointer-events-none absolute bottom-6 left-4 text-[11px] font-bold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                        {etiquette[2]}
                      </span>
                      <span className="pointer-events-none absolute bottom-6 right-4 text-[11px] font-bold tracking-wide text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                        {etiquette[3]}
                      </span>
                    </div>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Page 2 : ÉVOLUTION DU DOCUMENT (Tableau9 blanc) */}
        <div data-section="evolution" className="flex min-h-[760px] flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
          <div>
            <EntetePagePe texte={cfg.identite.entetePe} color={cPe.couleurs.enteteGris} />
            <h3 className="mb-8 text-center text-[17px] font-bold text-black">ÉVOLUTION DU DOCUMENT</h3>
            <table className="w-full border-collapse text-[12px] text-black">
              <thead>
                <tr className="border-b border-black font-normal">
                  <th className="w-[16%] border-r border-black px-2 py-1.5 text-center font-normal">Édition</th>
                  <th className="w-[17%] border-r border-black px-2 py-1.5 text-center font-normal">Date</th>
                  <th className="w-[67%] px-2 py-1.5 text-left font-normal">Nature de la modification</th>
                </tr>
              </thead>
              <tbody>
                {evolRows.map((e, i) => (
                  <tr key={i}>
                    <td className="border-r border-black px-2 py-1.5 text-center">{e.edition || "\u00A0"}</td>
                    <td className="border-r border-black px-2 py-1.5 text-center">{e.date || "\u00A0"}</td>
                    <td className="px-2 py-1.5 text-left">{e.nature || "\u00A0"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PiedPagePe mention={cfg.identite.mentionDiffusion} color={cPe.couleurs.mentionRouge} totalPages={totalPages} num={2} />
        </div>

        {/* Page 3 : NOM DU PRODUIT + Photos + Tableau7 */}
        <div data-section="produit" className="flex min-h-[760px] flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
          <div>
            <EntetePagePe texte={cfg.identite.entetePe} color={cPe.couleurs.enteteGris} />
            <h3
              className="mb-8 text-center text-[24px] font-normal"
              style={{ color: cPe.couleurs.accent }}
            >
              {nomProduit || "NOM DU PRODUIT"}
            </h3>

            {photos.length === 1 && (
              <figure className="my-6 flex flex-col items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photos[0]!.dataUrl}
                  alt={photos[0]!.legende || photos[0]!.nom}
                  className="max-h-[260px] max-w-full object-contain"
                />
                {photos[0]!.legende && (
                  <figcaption className="mt-1.5 text-[10.5px] italic text-slate-600">{photos[0]!.legende}</figcaption>
                )}
              </figure>
            )}

            {photos.length >= 2 && (
              <div className="my-6 grid grid-cols-2 gap-6">
                {photos.map((ph, i) => (
                  <figure key={`${ph.nom}-${i}`} className="flex flex-col items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={ph.dataUrl}
                      alt={ph.legende || ph.nom}
                      className="h-[230px] w-full object-contain"
                    />
                    {ph.legende && (
                      <figcaption className="mt-1 text-center text-[10.5px] italic text-slate-600">{ph.legende}</figcaption>
                    )}
                  </figure>
                ))}
              </div>
            )}

            <table className="mt-8 w-full border-collapse border border-black text-[12px] text-black">
              <tbody>
                {metaRows.map((row) => {
                  const rempli = row.valeur.trim().length > 0;
                  return (
                    <tr key={row.label}>
                      <td className="w-[29%] border border-black px-2.5 py-2 text-left font-bold text-black">
                        {row.label}
                      </td>
                      <td
                        className={cn(
                          "border border-black px-2.5 py-2 text-center",
                          rempli ? "text-black" : "italic text-[#b2b2b2]",
                        )}
                      >
                        {rempli ? row.valeur : row.placeholder}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PiedPagePe mention={cfg.identite.mentionDiffusion} color={cPe.couleurs.mentionRouge} totalPages={totalPages} num={3} />
        </div>
    </>
  );
}

/** Aperçu officiel temps réel du Programme d'Évaluation (PE), fidèle à `PE_Modele_BOULANGIX.odt`. */
export function FeuillePeOfficielle({ pe, celluleId }: { pe: DonneesDocumentPE; celluleId?: string }) {
  const cfg = obtenirConfigCellule(celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const aides = cPe.aidesRedaction;
  const abrevRows =
    pe.abreviations.length > 0
      ? pe.abreviations
      : [
          { sigle: "", signification: "" },
          { sigle: "", signification: "" },
        ];

  const configRows =
    pe.configurations.length > 0 ? pe.configurations : [{ numero: "", produit: "", nom: "" }];

  const metaRows: { label: string; valeur: string; placeholder: string }[] = [
    { label: "Fabricant", valeur: pe.fabricant, placeholder: "Nom du fabricant" },
    { label: "Références", valeur: pe.referencesProduit, placeholder: "Référence fabricant" },
    { label: "Version testée", valeur: pe.versionTestee, placeholder: "Version précise du produit" },
    { label: "Date des essais", valeur: pe.dateEssais, placeholder: "jj / mm / aaaa" },
    { label: "Testeurs", valeur: pe.testeurs, placeholder: "Noms des personnels ayant réalisé les tests" },
    { label: "Numéro de rapport", valeur: pe.numeroDocument, placeholder: "AAAAMMJJ_RE_NOM" },
  ];

  const sommaire = [
    { titre: "1 - Destinataires", page: 5 },
    { titre: "2 - Références", page: 5 },
    { titre: "3 - Abréviations", page: 5 },
    { titre: "4 - Contexte général", page: 5 },
    { titre: "5 - Description du matériel", page: 5 },
    { titre: "6 - Programme détaillé des essais", page: 5 },
    { titre: "7 - Objectifs calendaires", page: 6 },
    { titre: "8 - Contraintes chronologiques des essais", page: 6 },
    { titre: "9 - Convention de preuve entre les 2 parties", page: 6 },
    { titre: "10 - Annexes", page: 6 },
  ];

  const totalPages = 6;

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6 font-sans text-[12px] leading-snug text-black">
      <PagesLiminairesEvaluation
        titreDocument={cPe.titre}
        auteur={pe.auteur}
        numeroDocument={pe.numeroDocument}
        titreEvaluation={pe.titreEvaluation || pe.nomProjet}
        evolutions={pe.evolutions}
        nomProduit={pe.nomProduit || pe.nomProjet}
        photos={pe.photos}
        metaRows={metaRows}
        totalPages={totalPages}
        celluleId={celluleId}
      />

      {/* Page 4 : Sommaire */}
      <div className="flex min-h-[760px] flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
        <div>
          <EntetePagePe texte={cfg.identite.entetePe} color={cPe.couleurs.enteteGris} />
          <h3 className="mb-6 text-[18px] font-bold text-black">Sommaire</h3>
          <div className="space-y-2.5">
            {sommaire.map((item) => (
              <div key={item.titre} className="flex items-baseline gap-2 text-[12px] text-black">
                <span>{item.titre}</span>
                <span className="flex-1 border-b border-dotted border-slate-400" />
                <span>{item.page}</span>
              </div>
            ))}
          </div>
        </div>
        <PiedPagePe mention={cfg.identite.mentionDiffusion} color={cPe.couleurs.mentionRouge} totalPages={totalPages} num={4} />
      </div>

      {/* Page 5 : Sections 1 à 6 */}
      <div className="flex min-h-[760px] flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
        <div>
          <EntetePagePe texte={cfg.identite.entetePe} color={cPe.couleurs.enteteGris} />

          <section data-section="diffusion">
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="1 - Destinataires" />
            <p className="mt-1">Diffusion externe :</p>
            <ul className="list-disc pl-8">
              {(pe.destinatairesExternes.length > 0 ? pe.destinatairesExternes : ["A REMPLIR"]).map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
            <p className="mt-2">Diffusion interne :</p>
            <ul className="list-disc pl-8">
              {(pe.destinatairesInternes.length > 0
                ? pe.destinatairesInternes
                : [`A REMPLIR (FORMAT : ${cfg.identite.formatDiffusionInterne})`]
              ).map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </section>

          <section>
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="2 - Références" />
            {pe.referencesDoc.length > 0 ? (
              <div className="space-y-0.5 pl-4">
                {pe.referencesDoc.map((r, i) => (
                  <p key={i}>
                    [{i + 1}] {r}
                  </p>
                ))}
              </div>
            ) : (
              <p className="pl-4 text-slate-600">—</p>
            )}
          </section>

          <section>
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="3 - Abréviations" />
            <table className="mt-1 w-full border-collapse border border-slate-400 text-[11.5px] text-slate-900">
              <thead>
                <tr className="text-white" style={{ backgroundColor: cPe.couleurs.bandeau }}>
                  <th className="w-[25%] border border-slate-400 px-2.5 py-1.5 text-center font-bold">Sigle</th>
                  <th className="border border-slate-400 px-2.5 py-1.5 text-left font-bold">Signification</th>
                </tr>
              </thead>
              <tbody>
                {abrevRows.map((a, i) => (
                  <tr key={i} className="bg-white">
                    <td className="border border-slate-400 px-2.5 py-1.5 text-center font-semibold text-slate-900">
                      {a.sigle || "\u00A0"}
                    </td>
                    <td className="border border-slate-400 px-2.5 py-1.5 text-left text-slate-700">
                      {a.signification || "\u00A0"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section data-section="contexte">
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="4 - Contexte général" />
            <p className="whitespace-pre-line">{pe.contexteGeneral || aides.contexteGeneral}</p>
          </section>

          <section>
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="5 - Description du matériel" />
            <p className="whitespace-pre-line">{pe.descriptionMateriel || aides.descriptionMateriel}</p>
          </section>

          <section data-section="objectif">
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="6 - Programme détaillé des essais" />
            <p className="whitespace-pre-line">{pe.objectifGeneral || aides.programmeEssais}</p>

            {/* Config (Object 2) centré ~86% */}
            <table className="mx-auto my-4 w-[86%] border-collapse border border-slate-400 text-[11px] text-slate-900">
              <thead>
                <tr className="text-white" style={{ backgroundColor: cPe.couleurs.tableauProgramme }}>
                  <th className="border border-slate-400 px-2 py-1.5 text-center font-bold">N° de configuration</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center font-bold">Produit</th>
                  <th className="border border-slate-400 px-2 py-1.5 text-center font-bold">Nom</th>
                </tr>
              </thead>
              <tbody>
                {configRows.map((cf, i) => (
                  <tr key={i} className="bg-white">
                    <td className="border border-slate-400 px-2 py-1.5 text-center font-semibold text-slate-900">
                      {cf.numero || "\u00A0"}
                    </td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center text-slate-900">
                      {cf.produit || "\u00A0"}
                    </td>
                    <td className="border border-slate-400 px-2 py-1.5 text-center text-slate-700">
                      {cf.nom || "\u00A0"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Programme détaillé harmonisé (#355269 uniforme, catégories #eef3f8 texte #355269, bordures slate-400) */}
            <table className="my-4 w-full border-collapse border border-slate-400 text-[11px] text-slate-900">
              <thead>
                <tr className="text-white" style={{ backgroundColor: cPe.couleurs.tableauProgramme }}>
                  <th className="w-[13%] border border-slate-400 px-1.5 py-1.5 text-center font-bold">Item</th>
                  <th className="w-[41%] border border-slate-400 px-1.5 py-1.5 text-center font-bold">
                    Essais (méthodologie/description)
                  </th>
                  <th className="w-[13%] border border-slate-400 px-1.5 py-1.5 text-center font-bold">
                    Configuration
                  </th>
                  <th className="w-[16%] border border-slate-400 px-1.5 py-1.5 text-center font-bold">
                    Mesures/relevés
                  </th>
                  <th className="w-[17%] border border-slate-400 px-1.5 py-1.5 text-center font-bold">
                    Matériel nécessaire
                  </th>
                </tr>
              </thead>
              <tbody>
                {pe.criteresParCategorie.map((g) => {
                  const rows =
                    g.criteres.length > 0
                      ? g.criteres
                      : [{ intitule: "", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" }];
                  return rows.map((cr, ri) => (
                    <tr
                      key={`${g.categorie}-${ri}`}
                      data-section={ri === 0 ? `cat-${g.categorie}` : undefined}
                      className="bg-white"
                    >
                      {ri === 0 && (
                        <td
                          rowSpan={rows.length}
                          className="border border-slate-400 px-1.5 py-1.5 text-center align-middle font-bold"
                          style={{ backgroundColor: cPe.couleurs.fondTableau, color: cPe.couleurs.bandeau }}
                        >
                          {g.libelle}
                        </td>
                      )}
                      <td className="border border-slate-400 px-2 py-1.5">
                        {cr.intitule && (
                          <span className={cr.methodologie ? "font-semibold text-slate-900" : "text-slate-900"}>
                            {cr.intitule}
                          </span>
                        )}
                        {cr.methodologie && <span className="mt-0.5 block text-[10.5px] text-slate-600">{cr.methodologie}</span>}
                        {!cr.intitule && !cr.methodologie && "\u00A0"}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-1.5 text-center">{cr.configuration || "\u00A0"}</td>
                      <td className="border border-slate-400 px-1.5 py-1.5 text-center">{cr.mesures || "\u00A0"}</td>
                      <td className="border border-slate-400 px-1.5 py-1.5 text-center">{cr.materielNecessaire || "\u00A0"}</td>
                    </tr>
                  ));
                })}
              </tbody>
            </table>

            {/* Définitions des 4 catégories en #666666 italique avec libellé souligné */}
            <div className="mt-3 space-y-2 text-[11px] italic text-[#666666]">
              {pe.criteresParCategorie.map((g) => (
                <div key={g.categorie}>
                  <p className="underline">{g.titrePe} :</p>
                  <p>{g.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
        <PiedPagePe mention={cfg.identite.mentionDiffusion} color={cPe.couleurs.mentionRouge} totalPages={totalPages} num={5} />
      </div>

      {/* Page 6 : Sections 7 à 10 */}
      <div className="flex min-h-[760px] flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
        <div>
          <EntetePagePe texte={cfg.identite.entetePe} color={cPe.couleurs.enteteGris} />

          <section data-section="calendrier">
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="7 - Objectifs calendaires" />
            <p className="whitespace-pre-line">{pe.objectifsCalendaires || aides.objectifsCalendaires}</p>
          </section>

          <section>
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="8 - Contraintes chronologiques des essais" />
            <p className="whitespace-pre-line">{pe.contraintesChronologiques || aides.contraintesChronologiques}</p>
          </section>

          <section>
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="9 - Convention de preuve entre les 2 parties" />
            <p className="whitespace-pre-line">{pe.conventionPreuve || aides.conventionPreuve}</p>
          </section>

          <section>
            <TitreSectionPe color={cPe.couleurs.bandeau} texte="10 - Annexes" />
            <p className="whitespace-pre-line">{pe.annexesTexte || "—"}</p>
          </section>
        </div>
        <PiedPagePe mention={cfg.identite.mentionDiffusion} color={cPe.couleurs.mentionRouge} totalPages={totalPages} num={6} />
      </div>
    </div>
  );
}

/** Aperçu officiel de la Fiche d'Évaluation (FE) — sans colonne ITEM ni bloc BILAN. */
export function FeuilleFeOfficielle({ fe, celluleId }: { fe: DonneesDocumentFE; celluleId?: string }) {
  const cfg = obtenirConfigCellule(celluleId);
  const cFe = CONFIG_ORGANISATION.fe;

  return (
    <div className="mx-auto flex max-w-[780px] flex-col gap-3 rounded border border-slate-300 bg-white p-4 text-[11px] text-slate-900 shadow-xs">
      {/* Bandeau supérieur FE */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-xs px-3 py-2 text-white"
        style={{ background: cFe.couleurs.bandeau }}
      >
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.logoCelluleWeb} alt="" className="h-11 w-11 rounded-xs bg-white/95 object-contain p-0.5" />
          <div>
            <p className="text-sm font-extrabold tracking-wide">{cFe.titre}</p>
            <p className="text-xs font-medium text-slate-200">{fe.nomProjet || "NOM DU PROJET"}</p>
          </div>
        </div>
        <div className="rounded border border-slate-700 bg-white px-3 py-1 text-center text-slate-900">
          <p className="text-[9px] font-bold uppercase tracking-wide" style={{ color: cFe.couleurs.bandeau }}>
            Moyenne générale
          </p>
          <p className="text-base font-extrabold">
            {fe.moyenneGenerale !== null ? `${fe.moyenneGenerale.toFixed(2)} / 5` : "— / 5"}
          </p>
        </div>
      </div>

      {/* Pyramide + Résumé 4 catégories */}
      <div className="grid gap-3 md:grid-cols-[260px_1fr]">
        <div className="rounded border border-slate-200 bg-slate-50/60 p-2">
          <PyramideRadar
            compact
            ergonomie={fe.pyramide.ergonomie}
            performance={fe.pyramide.performance}
            robustesse={fe.pyramide.robustesse}
          />
        </div>
        <div className="flex flex-col justify-between gap-2 rounded border border-slate-200 p-2.5">
          <div className="grid gap-1.5 sm:grid-cols-2">
            {fe.categories.map((cat) => (
              <div key={cat.categorie} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                <span className="font-semibold">{cat.titreFe}</span>
                <span className="font-bold" style={{ color: cFe.couleurs.bandeau }}>
                  {cat.moyenne !== null ? `${cat.moyenne.toFixed(2)} / 5` : "—"}
                </span>
              </div>
            ))}
          </div>
          <p className="text-[10.5px] text-slate-600">
            {fe.nbRepondantsOperateurs} avis opérateur(s)
            {fe.tauxRecommandation !== null ? ` · ${fe.tauxRecommandation} % recommandent` : ""}
          </p>
        </div>
      </div>

      {/* Matrice 4 catégories (SANS colonne ITEM) */}
      {fe.categories.map((cat) => (
        <div key={cat.categorie} className="overflow-hidden rounded border border-slate-300">
          <div
            className="flex items-center justify-between px-2.5 py-1 text-[11px] font-bold text-white"
            style={{ background: cFe.couleurs.section }}
          >
            <span>{cat.titreFe}</span>
            <span>Moyenne : {cat.moyenne !== null ? `${cat.moyenne.toFixed(2)} / 5` : "—"}</span>
          </div>
          {cat.criteres.length === 0 ? (
            <p className="px-2.5 py-2 text-[10.5px] italic text-slate-500">Aucun critère défini dans le PE.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[10.5px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="border-t border-r border-slate-300 px-2 py-1 text-left">Critère</th>
                    {fe.evaluateurs.map((ev, ei) => (
                      <th key={ei} className="w-16 border-t border-r border-slate-300 px-1.5 py-1 text-center">
                        {ev.estCellule ? "CELLULE" : ev.trigramme || ev.onglet}
                      </th>
                    ))}
                    <th className="w-16 border-t border-slate-300 px-1.5 py-1 text-center">Moy.</th>
                  </tr>
                </thead>
                <tbody>
                  {cat.criteres.map((c) => (
                    <tr key={c.id}>
                      <td className="border-t border-r border-slate-200 px-2 py-1">{c.intitule}</td>
                      {fe.evaluateurs.map((ev, ei) => {
                        const n = c.notesParEvaluateur[ei] ?? null;
                        return (
                          <td
                            key={ei}
                            className={cn(
                              "border-t border-r border-slate-200 px-1.5 py-1 text-center",
                              ev.estCellule && n !== null && "bg-sky-50 font-semibold text-sky-900",
                            )}
                          >
                            {n !== null ? n : "—"}
                          </td>
                        );
                      })}
                      <td className="border-t border-slate-200 bg-slate-50 px-1.5 py-1 text-center font-bold">
                        {c.moyenne !== null ? c.moyenne.toFixed(2) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}


function CelluleNiveau({ valeur }: { valeur: number | null }) {
  const niveau = CONFIG_ORGANISATION.re.echelleComparatif.find((e) => e.valeur === valeur);
  if (!niveau) return <span className="text-slate-400">- / +</span>;
  return (
    <span className="font-bold" style={{ color: niveau.couleur }} title={niveau.libelle}>
      {symboleComparatif(valeur)}
    </span>
  );
}

/** Cellule « Commentaires » du RE : résumé de la cellule puis chaque commentaire coloré selon son auteur. */
function CommentairesRe({ resume, commentaires }: { resume: string; commentaires: DonneesDocumentRE["categories"][number]["criteres"][number]["commentaires"] }) {
  if (!resume && commentaires.length === 0) return <>{"\u00A0"}</>;
  return (
    <div className="space-y-0.5">
      {resume ? <p className="whitespace-pre-line">{resume}</p> : null}
      {commentaires.map((c, i) => (
        <p key={`${c.cle}-${i}`} style={{ color: c.couleur }} className={resume ? "text-[10.5px]" : undefined}>
          <span className="font-semibold">{c.etiquette} :</span> {c.texte}
        </p>
      ))}
    </div>
  );
}

/** Aperçu officiel temps réel du Rapport d'Évaluation (RE), fidèle à `RE_Modele_BOULANGIX.odt`. */
export function FeuilleReOfficielle({ re, celluleId }: { re: DonneesDocumentRE; celluleId?: string }) {
  const cfg = obtenirConfigCellule(celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const cRe = CONFIG_ORGANISATION.re;
  const aides = cRe.aidesRedaction;
  const sec = cRe.sections;
  const bleu = cPe.couleurs.bandeau;
  const totalPages = 9;

  const metaRows = [
    { label: "Fabricant", valeur: re.fabricant, placeholder: "Nom du fabricant" },
    { label: "Références", valeur: re.referencesProduit, placeholder: "Référence fabricant" },
    { label: "Version testée", valeur: re.versionTestee, placeholder: "Version précise du produit" },
    { label: "Date des essais", valeur: re.dateEssais, placeholder: "jj / mm / aaaa" },
    { label: "Testeurs", valeur: re.testeurs, placeholder: "Noms des PAX ayant réalisé les tests" },
    { label: "Numéro de rapport", valeur: re.numeroDocument, placeholder: "AAAAMMJJ_RE_NOM" },
  ];

  const sommaire: { titre: string; page: number; niveau?: 2 }[] = [
    { titre: `1. ${sec.destinataires}`, page: 5 },
    { titre: `2. ${sec.references}`, page: 5 },
    { titre: `3. ${sec.abreviations}`, page: 5 },
    { titre: `4. ${sec.contexte}`, page: 5 },
    { titre: `5. ${sec.description}`, page: 5 },
    { titre: `6. ${sec.resultats}`, page: 6 },
    ...re.categories.map((c, i) => ({ titre: `6.${i + 1}. ${c.titre}`, page: 6, niveau: 2 as const })),
    { titre: `7. ${sec.fournisseur}`, page: 7 },
    { titre: `8. ${sec.marche}`, page: 7 },
    { titre: `9. ${sec.comparatif}`, page: 7 },
    { titre: `10. ${sec.synthese}`, page: 8 },
    { titre: `11. ${sec.conclusion}`, page: 8 },
    { titre: `12. ${sec.annexes}`, page: 9 },
  ];

  const abrevRows = re.abreviations.length > 0 ? re.abreviations : [{ sigle: "", signification: "" }];
  const aide = (texte: string, aideTexte: string) =>
    texte ? (
      <p className="whitespace-pre-line text-justify">{texte}</p>
    ) : (
      <p className="italic text-[#b2b2b2]">{aideTexte}</p>
    );
  const page = (num: number, contenu: React.ReactNode) => (
    <div className="flex min-h-[760px] flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
      <div>
        <EntetePagePe texte={cfg.identite.entetePe} color={cPe.couleurs.enteteGris} />
        {contenu}
      </div>
      <PiedPagePe mention={cfg.identite.mentionDiffusion} color={cPe.couleurs.mentionRouge} totalPages={totalPages} num={num} />
    </div>
  );
  const note = (n: number | null, sur: number) => (n !== null ? `${formaterNoteRE(n)}/${sur}` : `/${sur}`);

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6 font-sans text-[12px] leading-snug text-black">
      <PagesLiminairesEvaluation
        titreDocument={cRe.titre}
        auteur={re.auteur}
        numeroDocument={re.numeroDocument}
        titreEvaluation={re.titreEvaluation}
        evolutions={re.evolutions}
        nomProduit={re.nomProduit}
        photos={re.photos}
        metaRows={metaRows}
        totalPages={totalPages}
        celluleId={celluleId}
      />

      {page(
        4,
        <>
          <h3 className="mb-6 text-[18px] font-bold text-black">Sommaire</h3>
          <div className="space-y-2">
            {sommaire.map((item) => (
              <div
                key={item.titre}
                className={cn("flex items-baseline gap-2 text-[12px] text-black", item.niveau === 2 && "pl-5 text-[11.5px]")}
              >
                <span>{item.titre}</span>
                <span className="flex-1 border-b border-dotted border-slate-400" />
                <span>{item.page}</span>
              </div>
            ))}
          </div>
        </>,
      )}

      {page(
        5,
        <>
          <section data-section="diffusion">
            <TitreSectionPe color={bleu} texte={`1. ${sec.destinataires}`} />
            <p>Diffusion externe :</p>
            <ul className="list-[circle] pl-10">
              {(re.destinatairesExternes.length > 0 ? re.destinatairesExternes : ["A REMPLIR"]).map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
            <p className="mt-2">Diffusion interne :</p>
            <ul className="list-[circle] pl-10">
              {(re.destinatairesInternes.length > 0 ? re.destinatairesInternes : ["A REMPLIR"]).map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
            <TitreSectionPe color={bleu} texte={`2. ${sec.references}`} />
            {re.referencesDoc.length > 0 ? (
              re.referencesDoc.map((r, i) => (
                <p key={i}>
                  [{i + 1}] {r}
                </p>
              ))
            ) : (
              <p className="text-slate-500">—</p>
            )}
            <TitreSectionPe color={bleu} texte={`3. ${sec.abreviations}`} />
            <table className="mx-auto w-[90%] border-collapse border border-black text-[11.5px]">
              <thead>
                <tr>
                  <th className="w-[35%] border border-black px-2 py-1 font-bold">Sigle</th>
                  <th className="border border-black px-2 py-1 font-bold">Signification</th>
                </tr>
              </thead>
              <tbody>
                {abrevRows.map((a, i) => (
                  <tr key={i}>
                    <td className="border border-black px-2 py-0.5 text-center font-semibold">{a.sigle || "\u00A0"}</td>
                    <td className="border border-black px-2 py-0.5">{a.signification || "\u00A0"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section data-section="contexte">
            <TitreSectionPe color={bleu} texte={`4. ${sec.contexte}`} />
            {aide(re.contexteGeneral, aides.contexteGeneral)}
            <TitreSectionPe color={bleu} texte={`5. ${sec.description}`} />
            {aide(re.descriptionMateriel, aides.descriptionMateriel)}
          </section>
        </>,
      )}

      {page(
        6,
        <>
          <section data-section="resultats">
            <TitreSectionPe color={bleu} texte={`6. ${sec.resultats}`} />
            {aide(re.introductionResultats, aides.resultats)}
            {re.legendeCommentaires.length > 0 ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-slate-600">
                <span>Légende des commentaires :</span>
                {re.legendeCommentaires.map((l) => (
                  <span key={l.cle} className="inline-flex items-center gap-1 font-semibold" style={{ color: l.couleur }}>
                    <span className="inline-block size-2 rounded-sm" style={{ backgroundColor: l.couleur }} />
                    {l.libelle}
                  </span>
                ))}
              </p>
            ) : null}
          </section>
          {re.categories.map((cat, ci) => (
            <section key={cat.categorie} data-section={`res-${cat.categorie}`} className="mt-4">
              <h5 className="mb-2 pl-6 text-[13px] italic" style={{ color: bleu }}>
                6.{ci + 1}.&nbsp;&nbsp;&nbsp;{cat.titre}
              </h5>
              {cat.description ? (
                <p className="mb-2 whitespace-pre-line">{cat.description}</p>
              ) : (
                <p className="mb-2 italic text-[#b2b2b2]">{aides.descriptionCategorie}</p>
              )}
              <table className="w-full border-collapse border border-black text-[11.5px]">
                <thead>
                  <tr>
                    <th className="w-[22%] border border-black px-2 py-1 font-bold">Critère{cat.colonneLibre === "Mesure" ? "" : "s"}</th>
                    <th className="w-[12%] border border-black px-2 py-1 font-bold">Note /5</th>
                    <th className="border border-black px-2 py-1 font-bold">{cat.colonneLibre}</th>
                  </tr>
                </thead>
                <tbody>
                  {(cat.criteres.length > 0
                    ? cat.criteres
                    : [{ id: "vide", intitule: "", note: null, nbNotes: 0, notes: [], resume: "", commentaires: [] }]
                  ).map((cr) => (
                    <tr key={cr.id}>
                      <td className="border border-black px-2 py-1">{cr.intitule || "\u00A0"}</td>
                      <td className="border border-black px-2 py-1 text-center">{note(cr.note, 5)}</td>
                      <td className="border border-black px-2 py-1">
                        <CommentairesRe resume={cr.resume} commentaires={cr.commentaires} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </>,
      )}

      {page(
        7,
        <>
          <section data-section="fournisseur">
            <TitreSectionPe color={bleu} texte={`7. ${sec.fournisseur}`} />
            {aide(re.texteFournisseur, aides.fournisseur)}
            <table className="mx-auto mt-3 w-[80%] border-collapse border border-black text-[11.5px]">
              <tbody>
                {re.fournisseur.map((f) => (
                  <tr key={f.cle}>
                    <td className="w-[30%] border border-black px-2 py-0.5 text-white" style={{ backgroundColor: "#2a6099" }}>
                      {f.libelle} :{f.cle === "prixTTC" ? <span className="float-right">TTC</span> : null}
                    </td>
                    <td className="border border-black px-2 py-0.5">{f.valeur || "\u00A0"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section data-section="marche">
            <TitreSectionPe color={bleu} texte={`8. ${sec.marche}`} />
            {aide(re.comparatifMarche, aides.comparatifMarche)}
          </section>
          <section data-section="comparatif">
            <TitreSectionPe color={bleu} texte={`9. ${sec.comparatif}`} />
            <p className="mb-2">
              {re.comparatif.sansMaterielActuel
                ? "Aucun matériel équivalent n’est actuellement en dotation."
                : `${aides.comparatif}${re.comparatif.materielActuel ? ` Matériel actuel : ${re.comparatif.materielActuel}.` : ""}`}
            </p>
            <table className="w-full border-collapse border border-black text-[11.5px]">
              <thead>
                <tr>
                  <th className="border border-black px-2 py-1.5 font-bold">Critère</th>
                  <th className="border border-black px-2 py-1.5 font-bold">Matériel actuel</th>
                  <th className="border border-black px-2 py-1.5 font-bold">Nouveau matériel</th>
                </tr>
              </thead>
              <tbody>
                {re.comparatif.lignes.map((l) => (
                  <tr key={l.cle}>
                    <td className="border border-black px-2 py-1">{l.libelle}</td>
                    <td className="border border-black px-2 py-1 text-center">
                      {re.comparatif.sansMaterielActuel ? <span className="text-slate-500">Sans objet</span> : <CelluleNiveau valeur={l.actuel} />}
                    </td>
                    <td className="border border-black px-2 py-1 text-center">
                      <CelluleNiveau valeur={l.nouveau} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>,
      )}

      {page(
        8,
        <>
          <section data-section="synthese">
            <TitreSectionPe color={bleu} texte={`10. ${sec.synthese}`} />
            <p className="mb-2 italic text-[#b2b2b2]">{aides.synthese}</p>
            <table className="w-[45%] border-collapse border border-black text-[11.5px]">
              <thead>
                <tr>
                  <th className="border border-black px-2 py-1 font-bold">Critère</th>
                  <th className="w-[38%] border border-black px-2 py-1 font-bold">Note /10</th>
                </tr>
              </thead>
              <tbody>
                {re.synthese.lignes.map((l) => (
                  <tr key={l.cle}>
                    <td className="border border-black px-2 py-0.5">{l.libelle}</td>
                    <td className="border border-black px-2 py-0.5 text-center">{note(l.note, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table className="mt-4 w-[45%] border-collapse border border-black text-[11.5px]">
              <tbody>
                <tr>
                  <td className="border border-black px-2 py-0.5 font-bold">Note finale</td>
                  <td className="w-[38%] border border-black px-2 py-0.5 text-center font-bold">{note(re.synthese.noteFinale, 10)}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section data-section="conclusion">
            <TitreSectionPe color={bleu} texte={`11. ${sec.conclusion}`} />
            <ul className="list-disc space-y-3 pl-6">
              <li>
                <span className="px-1 font-bold text-white" style={{ backgroundColor: "#127622" }}>
                  Points forts :
                </span>
                {re.pointsForts.length > 0 ? (
                  <ul className="mt-1 list-[circle] pl-5">
                    {re.pointsForts.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 italic text-[#b2b2b2]">{aides.pointsForts}</p>
                )}
              </li>
              <li>
                <span className="px-1 font-bold text-white" style={{ backgroundColor: "#c9211e" }}>
                  Limites :
                </span>
                {re.limites.length > 0 ? (
                  <ul className="mt-1 list-[circle] pl-5">
                    {re.limites.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 italic text-[#b2b2b2]">{aides.limites}</p>
                )}
              </li>
              <li>
                <span className="font-bold">Préconisations :</span>
                <div className="mt-1">{aide(re.preconisations, aides.preconisations)}</div>
              </li>
              <li>
                <span className="font-bold">Décision :</span>
                <div className="mt-2 flex flex-col gap-2">
                  {(Object.keys(cRe.decisions) as (keyof typeof cRe.decisions)[]).map((cle) => {
                    const d = cRe.decisions[cle];
                    const actif = re.decision === cle;
                    return (
                      <div key={cle} className={cn("flex items-start gap-2", !actif && "opacity-35")}>
                        <span className="mt-0.5 inline-block size-3.5 shrink-0 rounded-full" style={{ backgroundColor: d.couleur }} />
                        <div>
                          <p className={cn(actif && "font-bold")}>
                            {d.libelle}
                            {cle !== "FAVORABLE" ? " :" : ""}
                          </p>
                          {actif && cle !== "FAVORABLE" && (
                            <p className={cn("pl-1", re.justification ? "" : "italic text-[#b2b2b2]")}>
                              {re.justification || aides.decision}
                            </p>
                          )}
                          {actif && cle === "FAVORABLE" && re.justification && <p className="pl-1">{re.justification}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </li>
            </ul>
          </section>
        </>,
      )}

      {page(
        9,
        <section data-section="annexes">
          <TitreSectionPe color={bleu} texte={`12. ${sec.annexes}`} />
          <p className="whitespace-pre-line">{re.annexesTexte || "\u00A0"}</p>
        </section>,
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// CCAP valant acte d'engagement
// ---------------------------------------------------------------------------------------------

const CCAP = CONFIG_ORGANISATION.ccap;

function SegmentsCcap({ segments }: { segments: SegmentCCAP[] }) {
  return (
    <>
      {segments.map((s, i) => (
        <span
          key={i}
          className={cn(s.gras && "font-bold", s.italique && "italic")}
          style={s.manquant ? { backgroundColor: CCAP.couleurs.aCompleter } : undefined}
        >
          {s.t}
        </span>
      ))}
    </>
  );
}

function BlocCcap({ bloc }: { bloc: BlocCCAP }) {
  switch (bloc.type) {
    case "p":
      return (
        <p className={cn("text-justify", bloc.retrait && "pl-8", bloc.italique && "italic")}>
          <SegmentsCcap segments={bloc.segments} />
        </p>
      );
    case "puces":
      return (
        <ul className="list-disc space-y-0.5 pl-9">
          {bloc.items.map((it, i) => (
            <li key={i} className="text-justify">
              <SegmentsCcap segments={it} />
            </li>
          ))}
        </ul>
      );
    case "numeros":
      return (
        <ol className="list-decimal space-y-0.5 pl-9">
          {bloc.items.map((it, i) => (
            <li key={i} className="text-justify">
              <SegmentsCcap segments={it} />
            </li>
          ))}
        </ol>
      );
    case "tableau":
      return (
        <table className="w-full border-collapse text-[11px]">
          {bloc.entetes && (
            <thead>
              <tr>
                {bloc.entetes.map((e, i) => (
                  <th
                    key={i}
                    className="border border-black px-2 py-1 text-left font-bold"
                    style={{ width: `${(bloc.largeurs[i] ?? 0) * 100}%` }}
                  >
                    {e}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {bloc.lignes.map((l, li) => (
              <tr key={li} className={cn(bloc.derniereLigneGras && li === bloc.lignes.length - 1 && "font-bold")}>
                {l.map((c, ci) => (
                  <td
                    key={ci}
                    className={cn("h-5 border border-black px-2 py-0.5", bloc.alignDroite?.includes(ci) && "text-right")}
                    style={!bloc.entetes ? { width: `${(bloc.largeurs[ci] ?? 0) * 100}%` } : undefined}
                  >
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "cases":
      return (
        <div className="flex flex-col gap-0.5 pl-8">
          <span>{bloc.valeur === "non" ? "☒" : "☐"} NON</span>
          <span>{bloc.valeur === "oui" ? "☒" : "☐"} OUI</span>
        </div>
      );
  }
}

function PiedPageCcap({ numero, num }: { numero: string; num?: number }) {
  return (
    <div className="mt-8 flex items-end justify-between gap-4 border-t pt-2 text-[9px]" style={{ color: CCAP.couleurs.bleu }}>
      <span>
        Marché n°<span className="font-bold">{numero}</span>
      </span>
      <span>{CCAP.titre}</span>
      <span className="min-w-12 px-3 py-0.5 text-center text-white" style={{ backgroundColor: CCAP.couleurs.bleu }}>
        {num ?? "…"}
      </span>
    </div>
  );
}

export function FeuilleCcapOfficielle({ ccap }: { ccap: DonneesDocumentCCAP }) {
  const bleu = CCAP.couleurs.bleu;
  const annexes = [...ccap.annexes];
  while (annexes.length < 5) annexes.push({ intitule: "", libelle: [] });

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-6 font-sans text-[11px] leading-[1.45] text-black">
      {/* Page 1 : couverture */}
      <div data-section="couverture" className="flex min-h-[900px] flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
        <div className="flex flex-col gap-8">
          <div className="flex items-start justify-between">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={CCAP.logoWeb} alt={CCAP.logoAlt} className="h-20 w-auto object-contain" />
            <div className="text-right text-[10px]">
              <p className="mb-3 font-bold" style={{ color: CCAP.couleurs.organisme }}>
                {CCAP.entete.organisme}
              </p>
              {CCAP.entete.lignes.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </div>
          </div>
          <p className="mt-6 text-center text-[20px] font-bold">{ccap.titreProjet}</p>
          <div className="px-4 py-8 text-center text-[16px] font-bold text-white" style={{ backgroundColor: bleu }}>
            {CCAP.titreCouverture.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
          <div className="grid grid-cols-[30%_1fr] text-[10.5px]">
            <div className="py-3 pr-3 text-right text-white" style={{ backgroundColor: bleu }}>
              <p>Marché n°</p>
              <p>Procédure de passation</p>
            </div>
            <div className="py-3 pl-3">
              <p className="font-bold" style={{ color: bleu }}>
                {ccap.numeroMarche}
              </p>
              <p className="text-justify" style={{ color: CCAP.couleurs.procedure }}>
                {ccap.procedurePassation}
              </p>
            </div>
          </div>
          <div data-section="annexes">
            <p className="mb-2">
              Le présent CCAP comporte les {ccap.annexes.length} annexe{ccap.annexes.length > 1 ? "s" : ""} suivante
              {ccap.annexes.length > 1 ? "s" : ""} :
            </p>
            <table className="mx-6 w-[calc(100%-3rem)] border-collapse">
              <tbody>
                {annexes.map((a, i) => (
                  <tr key={i}>
                    <td className="h-5 w-[18%] border border-black px-2 py-0.5">{a.intitule}</td>
                    <td className="border border-black px-2 py-0.5">
                      <SegmentsCcap segments={a.libelle} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <PiedPageCcap numero={ccap.numeroMarche} num={1} />
      </div>

      {/* Page 2 : sommaire */}
      <div data-section="sommaire" className="flex flex-col justify-between border border-slate-300 bg-white px-10 py-8 shadow-xs">
        <div>
          <p className="mb-5 text-[16px] font-bold">SOMMAIRE</p>
          <ul className="space-y-1">
            {ccap.articles.map((a) => (
              <li key={a.id} className="flex items-baseline gap-1">
                <span className="shrink-0">
                  ARTICLE {a.numero}. {a.titre}
                </span>
                <span className="flex-1 border-b border-dotted border-slate-500" />
              </li>
            ))}
          </ul>
        </div>
        <PiedPageCcap numero={ccap.numeroMarche} num={2} />
      </div>

      {/* Corps : 24 articles */}
      <div className="flex flex-col border border-slate-300 bg-white px-10 py-8 shadow-xs">
        <div className="flex flex-col gap-2">
          {ccap.articles.map((a) => (
            <section key={a.id} data-section={a.id} className="flex flex-col gap-2 pt-4">
              <h4 className="flex gap-4 text-[14px] font-bold" style={{ color: bleu }}>
                <span className="shrink-0">ARTICLE {a.numero}.</span>
                <span>{a.titre}</span>
              </h4>
              {a.blocs.map((b, i) => (
                <BlocCcap key={i} bloc={b} />
              ))}
              {a.sousArticles.map((s) => (
                <div key={s.numero} data-section={`${a.id}-${s.numero}`} className="flex flex-col gap-2">
                  <p className="mt-1 pl-[1.2cm] text-[13px]">
                    {s.numero} - {s.titre}
                  </p>
                  {s.blocs.map((b, i) => (
                    <BlocCcap key={i} bloc={b} />
                  ))}
                </div>
              ))}
            </section>
          ))}
        </div>
        <PiedPageCcap numero={ccap.numeroMarche} />
      </div>
    </div>
  );
}
