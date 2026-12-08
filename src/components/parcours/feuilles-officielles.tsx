"use client";

import { Star, StarHalf } from "lucide-react";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import { entreesSommaire } from "@/lib/documents/contractuel";
import type {
  BlocContractuel,
  DonneesDocumentContractuel,
  DonneesDocumentFDP,
  DonneesDocumentFE,
  DonneesDocumentPE,
} from "@/lib/documents/types";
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

      <div className="border border-slate-800 px-4 py-5 text-center">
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
          <section key={si} className="flex flex-col gap-1.5">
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

        <section className="border-t pt-3">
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
      <div className="grid grid-cols-[1fr_120px] gap-1.5">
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

      <div className="grid grid-cols-3 gap-1.5">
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
        <div className="flex flex-col gap-1.5">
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
          <div className="grid grid-cols-2 gap-1.5">
            <Cadre titre="8. Points forts" icone="pointsForts" fond={FDP.couleurs.pointsForts} couleurTitre={FDP.couleurs.pointsFortsTitre}>
              <Liste items={fdp.pointsForts} aide={aides.pointsForts} />
            </Cadre>
            <Cadre titre="9. Limites" icone="limites" fond={FDP.couleurs.limites} couleurTitre={FDP.couleurs.limitesTitre}>
              <Liste items={fdp.limites} aide={aides.limites} />
            </Cadre>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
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

/** Aperçu officiel temps réel du Programme d'Évaluation (PE). */
export function FeuillePeOfficielle({ pe, celluleId }: { pe: DonneesDocumentPE; celluleId?: string }) {
  const cfg = obtenirConfigCellule(celluleId);
  const cPe = CONFIG_ORGANISATION.pe;
  const evolRows = [...pe.evolutions];
  while (evolRows.length < 3) evolRows.push({ edition: "", date: "", nature: "" });
  const abrevRows = [...pe.abreviations];
  while (abrevRows.length < 3) abrevRows.push({ sigle: "", signification: "" });

  return (
    <div className="mx-auto flex max-w-[740px] flex-col gap-5 text-[11.5px] leading-relaxed text-slate-900">
      {/* Couverture */}
      <div className="rounded border border-slate-300 bg-white p-5 shadow-xs">
        <div className="flex items-start justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.logoCelluleWeb} alt="" className="h-24 w-24 object-contain" />
          <div className="text-right">
            <p className="text-xs font-bold text-slate-900">{cfg.identite.entite}</p>
            <p className="mt-2 text-lg font-extrabold tracking-tight" style={{ color: cPe.couleurs.bandeau }}>
              {cPe.titre}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-700">Auteur : {pe.auteur || "—"}</p>
            <p className="mt-1 text-[11px] font-bold text-slate-900">{cfg.identite.documentCellule}</p>
            <p className="text-[11px] font-bold text-slate-900">N° {pe.numeroDocument}</p>
            <p className="text-[11px] font-bold text-slate-900">{cfg.identite.sigleCellule}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2 text-[10.5px] italic text-slate-600">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.logoEntiteWeb} alt="" className="h-5 w-5 object-contain" />
          <span>{cfg.identite.slogan}</span>
        </div>
        <p className="mt-3 text-sm font-bold text-slate-900">{pe.titreEvaluation || pe.nomProjet}</p>
        <div
          className="mt-3 flex items-center justify-center rounded-sm p-4"
          style={{ background: cPe.couleurs.accent }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cfg.images.peCouvertureWeb} alt="Illustration Programme d'Évaluation" className="max-h-44 rounded-xs object-contain" />
        </div>
      </div>

      {/* Page 2 : Évolution, photos & fiche produit */}
      <div className="flex flex-col gap-3 rounded border border-slate-300 bg-white p-5 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wide" style={{ color: cPe.couleurs.bandeau }}>
          Évolution du document
        </p>
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="text-white" style={{ background: cPe.couleurs.bandeau }}>
              <th className="w-20 border border-slate-400 px-2 py-1 text-left">Édition</th>
              <th className="w-28 border border-slate-400 px-2 py-1 text-left">Date</th>
              <th className="border border-slate-400 px-2 py-1 text-left">Nature de la modification</th>
            </tr>
          </thead>
          <tbody>
            {evolRows.map((e, i) => (
              <tr key={i}>
                <td className="border border-slate-300 px-2 py-1">{e.edition || " "}</td>
                <td className="border border-slate-300 px-2 py-1">{e.date || " "}</td>
                <td className="border border-slate-300 px-2 py-1">{e.nature || " "}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="rounded-xs px-3 py-2 text-center text-sm font-bold text-white" style={{ background: cPe.couleurs.bandeau }}>
          {pe.nomProduit || pe.nomProjet || "NOM DU PRODUIT"}
        </div>

        {pe.photos.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {pe.photos.map((ph, i) => (
              <figure key={`${ph.nom}-${i}`} className="rounded border border-slate-200 p-1.5 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ph.dataUrl} alt={ph.legende || ph.nom} className="mx-auto h-24 w-full object-contain" />
                <figcaption className="mt-1 text-[10px] italic text-slate-600">
                  {ph.principale ? "Principale (FDP) · " : `Photo ${i + 1} · `}
                  {ph.legende || ph.nom}
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        <table className="w-full border-collapse text-[11px]">
          <tbody>
            {[
              ["Fabricant", pe.fabricant || "—"],
              ["Références", pe.referencesProduit || "—"],
              ["Version testée", pe.versionTestee || "—"],
              ["Date des essais", pe.dateEssais || "jj / mm / aaaa"],
              ["Testeurs", pe.testeurs || "—"],
              ["Numéro de rapport", pe.numeroDocument || "—"],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="w-40 border border-slate-300 px-2 py-1 font-bold" style={{ background: cPe.couleurs.fondTableau }}>
                  {k}
                </td>
                <td className="border border-slate-300 px-2 py-1">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Sections 1 à 10 */}
      <div className="flex flex-col gap-3 rounded border border-slate-300 bg-white p-5 shadow-xs">
        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            1 - Destinataires
          </h4>
          <p className="mt-1 text-[11px] font-semibold">Diffusion externe :</p>
          <p className="pl-3">{pe.destinatairesExternes.length > 0 ? pe.destinatairesExternes.join(" · ") : "—"}</p>
          <p className="mt-1 text-[11px] font-semibold">Diffusion interne :</p>
          <p className="pl-3">{pe.destinatairesInternes.length > 0 ? pe.destinatairesInternes.join(" · ") : "—"}</p>
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            2 - Références
          </h4>
          {pe.referencesDoc.length > 0 ? (
            <ul className="pl-4">
              {pe.referencesDoc.map((r, i) => (
                <li key={i}>
                  [{i + 1}] {r}
                </li>
              ))}
            </ul>
          ) : (
            <p>—</p>
          )}
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            3 - Abréviations
          </h4>
          <table className="mt-1 w-full border-collapse text-[11px]">
            <thead>
              <tr className="text-white" style={{ background: cPe.couleurs.bandeau }}>
                <th className="w-28 border border-slate-400 px-2 py-1 text-left">Sigle</th>
                <th className="border border-slate-400 px-2 py-1 text-left">Signification</th>
              </tr>
            </thead>
            <tbody>
              {abrevRows.map((a, i) => (
                <tr key={i}>
                  <td className="border border-slate-300 px-2 py-1 font-semibold">{a.sigle || " "}</td>
                  <td className="border border-slate-300 px-2 py-1">{a.signification || " "}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            4 - Contexte général
          </h4>
          <p className="whitespace-pre-line">{pe.contexteGeneral || "—"}</p>
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            5 - Description du matériel
          </h4>
          <p className="whitespace-pre-line">{pe.descriptionMateriel || "—"}</p>
        </section>

        <section className="flex flex-col gap-2">
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            6 - Programme détaillé des essais
          </h4>
          {pe.objectifGeneral && <p className="whitespace-pre-line">Objectif : {pe.objectifGeneral}</p>}
          {pe.configurations.length > 0 && (
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="text-white" style={{ background: cPe.couleurs.bandeau }}>
                  <th className="border border-slate-400 px-2 py-1 text-left">N° config.</th>
                  <th className="border border-slate-400 px-2 py-1 text-left">Produit</th>
                  <th className="border border-slate-400 px-2 py-1 text-left">Nom</th>
                </tr>
              </thead>
              <tbody>
                {pe.configurations.map((cf, i) => (
                  <tr key={i}>
                    <td className="border border-slate-300 px-2 py-1">{cf.numero}</td>
                    <td className="border border-slate-300 px-2 py-1">{cf.produit}</td>
                    <td className="border border-slate-300 px-2 py-1">{cf.nom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <table className="w-full border-collapse text-[10.5px]">
            <thead>
              <tr className="text-white" style={{ background: cPe.couleurs.bandeau }}>
                <th className="w-24 border border-slate-400 px-1.5 py-1 text-left">Item</th>
                <th className="border border-slate-400 px-1.5 py-1 text-left">Critères / Essais</th>
                <th className="border border-slate-400 px-1.5 py-1 text-left">Configuration</th>
                <th className="border border-slate-400 px-1.5 py-1 text-left">Mesures / relevés</th>
                <th className="border border-slate-400 px-1.5 py-1 text-left">Matériel</th>
              </tr>
            </thead>
            <tbody>
              {pe.criteresParCategorie.map((g) => {
                const rows =
                  g.criteres.length > 0
                    ? g.criteres
                    : [{ intitule: "Aucun critère défini", methodologie: "", configuration: "", mesures: "", materielNecessaire: "" }];
                return rows.map((cr, ri) => (
                  <tr key={`${g.categorie}-${ri}`}>
                    {ri === 0 && (
                      <td
                        rowSpan={rows.length}
                        className="border border-slate-300 px-1.5 py-1 align-middle font-bold"
                        style={{ background: cPe.couleurs.fondTableau }}
                      >
                        {g.libelle}
                      </td>
                    )}
                    <td className="border border-slate-300 px-1.5 py-1">
                      <span className="font-medium">{cr.intitule}</span>
                      {cr.methodologie && <span className="block text-[10px] text-slate-600">{cr.methodologie}</span>}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1">{cr.configuration}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{cr.mesures}</td>
                    <td className="border border-slate-300 px-1.5 py-1">{cr.materielNecessaire}</td>
                  </tr>
                ));
              })}
            </tbody>
          </table>
          <div className="space-y-1 text-[10.5px] text-slate-600">
            {pe.criteresParCategorie.map((g) => (
              <p key={g.categorie}>
                <span className="font-semibold text-slate-800">{g.titrePe} :</span> {g.description}
              </p>
            ))}
          </div>
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            7 - Objectifs calendaires
          </h4>
          <p className="whitespace-pre-line">{pe.objectifsCalendaires || "—"}</p>
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            8 - Contraintes chronologiques des essais
          </h4>
          <p className="whitespace-pre-line">{pe.contraintesChronologiques || "—"}</p>
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            9 - Convention de preuve entre les 2 parties
          </h4>
          <p className="whitespace-pre-line">{pe.conventionPreuve || "—"}</p>
        </section>

        <section>
          <h4 className="font-bold" style={{ color: cPe.couleurs.bandeau }}>
            10 - Annexes
          </h4>
          <p className="whitespace-pre-line">{pe.annexesTexte || "—"}</p>
        </section>

        <p className="border-t pt-2 text-center text-[10px] font-bold text-rose-700">
          {cfg.identite.mentionDiffusion}
        </p>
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

