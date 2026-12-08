"use client";

import { Star, StarHalf } from "lucide-react";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import { entreesSommaire } from "@/lib/documents/contractuel";
import type { BlocContractuel, DonneesDocumentContractuel, DonneesDocumentFDP } from "@/lib/documents/types";
import { cn } from "@/lib/utils";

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
