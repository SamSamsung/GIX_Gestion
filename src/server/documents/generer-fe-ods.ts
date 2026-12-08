import "server-only";
import { CONFIG_ORGANISATION, obtenirConfigCellule } from "@/config/organisation";
import type { CategorieEvaluation } from "@/domain";
import type { DonneesDocumentFE } from "@/lib/documents/types";
import { chargerImageConfig } from "./assets";
import { construireZip, xmlEscape, type EntreeZip } from "./zip-odf";

function colLetter(idx: number): string {
  let n = idx;
  let out = "";
  while (n >= 0) {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  }
  return out;
}

interface FeuilleEvaluateur {
  onglet: string;
  trigramme: string;
  nom: string;
  evalIdx: number | null;
  remarquesParCategorie: Partial<Record<CategorieEvaluation, string>>;
}

/**
 * Génère la Fiche d'Évaluation (FE) au format LibreOffice Calc (.ods) :
 *  - Sans aucune colonne ITEM ;
 *  - Feuille `SYNTHESE` avec moyennes automatiques, moyenne générale et graphique pyramide (`Object 1` filled-radar) ;
 *  - Feuilles individuelles `CELLULE`, `TEST 01`… sans bloc BILAN manuel.
 */
export function genererFeOds(fe: DonneesDocumentFE, celluleId?: string): Uint8Array {
  const cfg = obtenirConfigCellule(celluleId);
  const cFe = CONFIG_ORGANISATION.fe;
  const mimetype = "application/vnd.oasis.opendocument.spreadsheet";

  const logoImg = chargerImageConfig(cfg.images.logoCellulePdf);
  const logoHref = logoImg ? `Pictures/fe-logo.${logoImg.ext}` : "";

  // Construire la liste des onglets évaluateurs : CELLULE + au moins TEST 01
  const feuilles: FeuilleEvaluateur[] = [];
  const idxCellule = fe.evaluateurs.findIndex((e) => e.estCellule);
  if (idxCellule >= 0) {
    const ev = fe.evaluateurs[idxCellule]!;
    feuilles.push({
      onglet: ev.onglet || "CELLULE",
      trigramme: ev.trigramme || "CEL",
      nom: ev.nom || "Cellule",
      evalIdx: idxCellule,
      remarquesParCategorie: ev.remarquesParCategorie ?? {},
    });
  } else {
    feuilles.push({
      onglet: "CELLULE",
      trigramme: "CEL",
      nom: "Cellule",
      evalIdx: null,
      remarquesParCategorie: {},
    });
  }

  let nbOps = 0;
  fe.evaluateurs.forEach((ev, idx) => {
    if (ev.estCellule) return;
    nbOps += 1;
    feuilles.push({
      onglet: ev.onglet || `TEST ${String(nbOps).padStart(2, "0")}`,
      trigramme: ev.trigramme || `OP${nbOps}`,
      nom: ev.nom,
      evalIdx: idx,
      remarquesParCategorie: ev.remarquesParCategorie ?? {},
    });
  });

  if (nbOps === 0) {
    feuilles.push({
      onglet: "TEST 01",
      trigramme: "",
      nom: "Opérateur 1",
      evalIdx: null,
      remarquesParCategorie: {},
    });
  }

  // Précalculer les coordonnées de chaque critère sur les feuilles évaluateurs (identiques sur toutes les feuilles)
  const coordCritere = new Map<string, { rowNum: number; scaleRowNum: number }>();
  {
    let r = 4; // Lignes 1-2 = en-tête, Ligne 3 = vide, Ligne 4 = 1re catégorie
    for (const cat of fe.categories) {
      const scaleRowNum = r + 1;
      r += 2; // ligne titre catégorie + ligne 1..5
      const lignes = cat.criteres.length > 0 ? cat.criteres : [{ id: `__empty_${cat.categorie}` }];
      for (const c of lignes) {
        if (!c.id.startsWith("__empty_")) {
          coordCritere.set(c.id, { rowNum: r, scaleRowNum });
        }
        r += 1;
      }
      r += 1; // ligne REMARQUES
    }
  }

  const construireFeuilleEvaluateur = (f: FeuilleEvaluateur): string => {
    const rows: string[] = [];
    rows.push(
      `<table:table-row table:style-name="roHdr">
        <table:table-cell table:style-name="ceBanner" office:value-type="string"><text:p/></table:table-cell>
        <table:table-cell table:style-name="ceBanner" table:number-columns-spanned="6" office:value-type="string"><text:p text:style-name="pBanner">${xmlEscape(cFe.titre)}</text:p></table:table-cell>
        <table:covered-table-cell table:number-columns-repeated="5"/>
        <table:table-cell table:style-name="ceBannerSub" office:value-type="string"><text:p text:style-name="pBannerRight">${xmlEscape(f.trigramme || "TRIGRAMME")}</text:p></table:table-cell>
      </table:table-row>`,
    );
    rows.push(
      `<table:table-row table:style-name="roHdr">
        <table:table-cell table:style-name="ceBanner" office:value-type="string"><text:p/></table:table-cell>
        <table:table-cell table:style-name="ceBanner" table:number-columns-spanned="6" office:value-type="string"><text:p text:style-name="pBannerSub">${xmlEscape(fe.nomProjet || "NOM DU PROJET")}</text:p></table:table-cell>
        <table:covered-table-cell table:number-columns-repeated="5"/>
        <table:table-cell table:style-name="ceBannerSub" office:value-type="string"><text:p text:style-name="pBannerSmall">${xmlEscape(f.nom)}</text:p></table:table-cell>
      </table:table-row>`,
    );
    rows.push(`<table:table-row table:style-name="roSpace"><table:table-cell table:number-columns-repeated="8"/></table:table-row>`);

    for (const cat of fe.categories) {
      rows.push(
        `<table:table-row table:style-name="roSec">
          <table:table-cell table:style-name="ceSec" table:number-columns-spanned="8" office:value-type="string"><text:p text:style-name="pSec">${xmlEscape(cat.titreFe)}</text:p></table:table-cell>
          <table:covered-table-cell table:number-columns-repeated="7"/>
        </table:table-row>`,
      );
      rows.push(
        `<table:table-row table:style-name="roScale">
          <table:table-cell table:style-name="ceColHdr" office:value-type="string"><text:p text:style-name="pHdr">Critère</text:p></table:table-cell>
          ${[1, 2, 3, 4, 5]
            .map(
              (n) =>
                `<table:table-cell table:style-name="ceScale" office:value-type="float" office:value="${n}"><text:p text:style-name="pScale">${n}</text:p></table:table-cell>`,
            )
            .join("")}
          <table:table-cell table:style-name="ceColHdr" table:number-columns-spanned="2" office:value-type="string"><text:p text:style-name="pHdr">Observations</text:p></table:table-cell>
          <table:covered-table-cell/>
        </table:table-row>`,
      );

      if (cat.criteres.length === 0) {
        rows.push(
          `<table:table-row table:style-name="roCrit">
            <table:table-cell table:style-name="ceCritEmpty" office:value-type="string"><text:p text:style-name="pCellSmall">Aucun critère défini dans cette catégorie</text:p></table:table-cell>
            <table:table-cell table:style-name="ceNote" table:number-columns-repeated="5"/>
            <table:table-cell table:style-name="ceObs" table:number-columns-spanned="2"/>
            <table:covered-table-cell/>
          </table:table-row>`,
        );
      } else {
        for (const c of cat.criteres) {
          const note = f.evalIdx !== null ? (c.notesParEvaluateur[f.evalIdx] ?? null) : null;
          const obs = f.evalIdx !== null ? (c.observationsParEvaluateur[f.evalIdx] ?? "") : "";
          const noteCells = [1, 2, 3, 4, 5]
            .map((n) =>
              note === n
                ? `<table:table-cell table:style-name="ceNote" office:value-type="string"><text:p text:style-name="pX">x</text:p></table:table-cell>`
                : `<table:table-cell table:style-name="ceNote"/>`,
            )
            .join("");
          rows.push(
            `<table:table-row table:style-name="roCrit">
              <table:table-cell table:style-name="ceCrit" office:value-type="string"><text:p text:style-name="pCell">${xmlEscape(c.intitule)}</text:p></table:table-cell>
              ${noteCells}
              <table:table-cell table:style-name="ceObs" table:number-columns-spanned="2" office:value-type="string"><text:p text:style-name="pCell">${xmlEscape(obs)}</text:p></table:table-cell>
              <table:covered-table-cell/>
            </table:table-row>`,
          );
        }
      }

      const rem = (f.remarquesParCategorie[cat.categorie] ?? "").trim();
      rows.push(
        `<table:table-row table:style-name="roRem">
          <table:table-cell table:style-name="ceRemLbl" office:value-type="string"><text:p text:style-name="pHdr">REMARQUES</text:p></table:table-cell>
          <table:table-cell table:style-name="ceRemVal" table:number-columns-spanned="7" office:value-type="string"><text:p text:style-name="pCell">${xmlEscape(rem)}</text:p></table:table-cell>
          <table:covered-table-cell table:number-columns-repeated="6"/>
        </table:table-row>`,
      );
    }

    return `<table:table table:name="${xmlEscape(f.onglet)}" table:style-name="ta1">
      <table:table-column table:style-name="coEvCrit"/>
      <table:table-column table:style-name="coEvNote" table:number-columns-repeated="5"/>
      <table:table-column table:style-name="coEvObs" table:number-columns-repeated="2"/>
      ${rows.join("\n")}
    </table:table>`;
  };

  // --- FEUILLE SYNTHESE ---
  const nbEv = feuilles.length;
  const colMoyIdx = 1 + nbEv;
  const colCatIdx = 2 + nbEv;
  const colMoyL = colLetter(colMoyIdx);
  const colCatL = colLetter(colCatIdx);
  const lastEvL = colLetter(nbEv);
  const totalColsSyn = 3 + nbEv;

  const synRows: string[] = [];
  const catRowMap = new Map<CategorieEvaluation, number>();

  // Calcul préalable des lignes de catégories sur SYNTHESE pour la formule MOYENNE GENERALE en Ligne 2
  {
    let r = 5; // 1-4 = bannière + en-têtes
    for (const cat of fe.categories) {
      catRowMap.set(cat.categorie, r);
      r += 1 + Math.max(1, cat.criteres.length);
    }
  }
  const catRefsAvg = Array.from(catRowMap.values())
    .map((rNum) => `[.${colCatL}${rNum}]`)
    .join(";");

  const logoDrawXml = logoImg
    ? `<draw:frame draw:z-index="1" draw:name="LogoFE" draw:style-name="grImg" svg:width="1.8cm" svg:height="1.8cm" svg:x="0.25cm" svg:y="0.15cm"><draw:image xlink:href="${logoHref}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`
    : "";

  const moyGenAttrs =
    fe.moyenneGenerale !== null
      ? `office:value-type="float" office:value="${fe.moyenneGenerale.toFixed(2)}"`
      : `office:value-type="string"`;
  const moyGenTxt = fe.moyenneGenerale !== null ? fe.moyenneGenerale.toFixed(2) : "-";

  synRows.push(
    `<table:table-row table:style-name="roHdr">
      <table:table-cell table:style-name="ceBanner" office:value-type="string">${logoDrawXml}<text:p/></table:table-cell>
      <table:table-cell table:style-name="ceBanner" table:number-columns-spanned="${nbEv}" office:value-type="string"><text:p text:style-name="pBanner">${xmlEscape(cFe.titre)}</text:p></table:table-cell>
      ${nbEv > 1 ? `<table:covered-table-cell table:number-columns-repeated="${nbEv - 1}"/>` : ""}
      <table:table-cell table:style-name="ceBannerSub" table:number-columns-spanned="2" office:value-type="string"><text:p text:style-name="pBannerSmall">MOYENNE GÉNÉRALE</text:p></table:table-cell>
      <table:covered-table-cell/>
    </table:table-row>`,
  );

  synRows.push(
    `<table:table-row table:style-name="roHdr">
      <table:table-cell table:style-name="ceBanner" office:value-type="string"><text:p/></table:table-cell>
      <table:table-cell table:style-name="ceBanner" table:number-columns-spanned="${nbEv}" office:value-type="string"><text:p text:style-name="pBannerSub">${xmlEscape(fe.nomProjet || "NOM DU PROJET")}</text:p></table:table-cell>
      ${nbEv > 1 ? `<table:covered-table-cell table:number-columns-repeated="${nbEv - 1}"/>` : ""}
      <table:table-cell table:style-name="ceMoyGen" table:number-columns-spanned="2" table:formula="of:=IFERROR(AVERAGE(${catRefsAvg});&quot;-&quot;)" ${moyGenAttrs}><text:p text:style-name="pMoyGen">${xmlEscape(moyGenTxt)}</text:p></table:table-cell>
      <table:covered-table-cell/>
    </table:table-row>`,
  );

  synRows.push(`<table:table-row table:style-name="roSpace"><table:table-cell table:number-columns-repeated="${totalColsSyn}"/></table:table-row>`);

  synRows.push(
    `<table:table-row table:style-name="roScale">
      <table:table-cell table:style-name="ceColHdr" office:value-type="string"><text:p text:style-name="pHdr">SYNTHÈSE (Critères)</text:p></table:table-cell>
      ${feuilles
        .map((f) => {
          const lbl = f.trigramme && f.trigramme !== f.onglet ? `${f.onglet} (${f.trigramme})` : f.onglet;
          return `<table:table-cell table:style-name="ceColHdrCenter" office:value-type="string"><text:p text:style-name="pScale">${xmlEscape(lbl)}</text:p></table:table-cell>`;
        })
        .join("")}
      <table:table-cell table:style-name="ceColHdrCenter" office:value-type="string"><text:p text:style-name="pScale">MOYENNE</text:p></table:table-cell>
      <table:table-cell table:style-name="ceColHdrCenter" office:value-type="string"><text:p text:style-name="pScale">CATÉGORIE</text:p></table:table-cell>
    </table:table-row>`,
  );

  let curRow = 5;
  for (const cat of fe.categories) {
    const startCritRow = curRow + 1;
    const countCrit = Math.max(1, cat.criteres.length);
    const endCritRow = curRow + countCrit;
    const catFormula =
      cat.criteres.length > 0
        ? `table:formula="of:=IFERROR(AVERAGE([.${colMoyL}${startCritRow}:.${colMoyL}${endCritRow}]);&quot;-&quot;)"`
        : "";
    const catValAttrs =
      cat.moyenne !== null
        ? `office:value-type="float" office:value="${cat.moyenne.toFixed(2)}"`
        : `office:value-type="string"`;
    const catTxt = cat.moyenne !== null ? cat.moyenne.toFixed(2) : "-";

    synRows.push(
      `<table:table-row table:style-name="roSec">
        <table:table-cell table:style-name="ceSec" table:number-columns-spanned="${1 + nbEv + 1}" office:value-type="string"><text:p text:style-name="pSec">${xmlEscape(cat.titreFe)}</text:p></table:table-cell>
        <table:covered-table-cell table:number-columns-repeated="${nbEv + 1}"/>
        <table:table-cell table:style-name="ceSecMoy" ${catFormula} ${catValAttrs}><text:p text:style-name="pSecMoy">${xmlEscape(catTxt)}</text:p></table:table-cell>
      </table:table-row>`,
    );
    curRow += 1;

    if (cat.criteres.length === 0) {
      synRows.push(
        `<table:table-row table:style-name="roCrit">
          <table:table-cell table:style-name="ceCritEmpty" office:value-type="string"><text:p text:style-name="pCellSmall">Aucun critère défini</text:p></table:table-cell>
          <table:table-cell table:style-name="ceSynVal" table:number-columns-repeated="${nbEv}"/>
          <table:table-cell table:style-name="ceSynMoy" office:value-type="string"><text:p text:style-name="pScale">-</text:p></table:table-cell>
          <table:table-cell table:style-name="ceSynMoy"/>
        </table:table-row>`,
      );
      curRow += 1;
    } else {
      for (const c of cat.criteres) {
        const coords = coordCritere.get(c.id)!;
        const evCells = feuilles
          .map((f) => {
            const sEsc = xmlEscape(f.onglet.replaceAll("'", "''"));
            const fStr = `of:=SUMPRODUCT((['${sEsc}'.$B${coords.rowNum}:.$F${coords.rowNum}]=&quot;x&quot;)*(['${sEsc}'.$B$${coords.scaleRowNum}:.$F$${coords.scaleRowNum}]))`;
            const note = f.evalIdx !== null ? (c.notesParEvaluateur[f.evalIdx] ?? 0) : 0;
            return `<table:table-cell table:style-name="ceSynVal" table:formula="${fStr}" office:value-type="float" office:value="${note ?? 0}"><text:p text:style-name="pScale">${note ?? 0}</text:p></table:table-cell>`;
          })
          .join("");
        const moyFormula = `of:=IFERROR(AVERAGEIF([.B${curRow}:.${lastEvL}${curRow}];&quot;&gt;0&quot;);&quot;-&quot;)`;
        const moyAttrs =
          c.moyenne !== null
            ? `office:value-type="float" office:value="${c.moyenne.toFixed(2)}"`
            : `office:value-type="string"`;
        const moyTxt = c.moyenne !== null ? c.moyenne.toFixed(2) : "-";
        synRows.push(
          `<table:table-row table:style-name="roCrit">
            <table:table-cell table:style-name="ceCrit" office:value-type="string"><text:p text:style-name="pCell">${xmlEscape(c.intitule)}</text:p></table:table-cell>
            ${evCells}
            <table:table-cell table:style-name="ceSynMoy" table:formula="${moyFormula}" ${moyAttrs}><text:p text:style-name="pScale">${xmlEscape(moyTxt)}</text:p></table:table-cell>
            <table:table-cell table:style-name="ceSynMoy"/>
          </table:table-row>`,
        );
        curRow += 1;
      }
    }
  }

  // Bloc Pyramide des statistiques (calcul automatique 3 axes pour le graphique chart:filled-radar)
  synRows.push(`<table:table-row table:style-name="roSpace"><table:table-cell table:number-columns-repeated="${totalColsSyn}"/></table:table-row>`);
  curRow += 1;

  synRows.push(
    `<table:table-row table:style-name="roSec">
      <table:table-cell table:style-name="ceSec" table:number-columns-spanned="${totalColsSyn}" office:value-type="string"><text:p text:style-name="pSec">PYRAMIDE DES STATISTIQUES (CALCUL AUTOMATIQUE)</text:p></table:table-cell>
      <table:covered-table-cell table:number-columns-repeated="${totalColsSyn - 1}"/>
    </table:table-row>`,
  );
  curRow += 1;

  const pyrStartRow = curRow;
  const axesPyr: { libelle: string; cat: CategorieEvaluation; val: number | null }[] = [
    { libelle: "ERGONOMIE", cat: "ERGONOMIE", val: fe.pyramide.ergonomie },
    { libelle: "PERFORMANCE", cat: "PERFORMANCE", val: fe.pyramide.performance },
    { libelle: "ROBUSTESSE", cat: "ROBUSTESSE", val: fe.pyramide.robustesse },
  ];
  for (const ax of axesPyr) {
    const srcRow = catRowMap.get(ax.cat)!;
    const fStr = `of:=IF(ISNUMBER([.${colCatL}${srcRow}]);[.${colCatL}${srcRow}];0)`;
    const numVal = ax.val ?? 0;
    synRows.push(
      `<table:table-row table:style-name="roCrit">
        <table:table-cell table:style-name="ceCrit" office:value-type="string"><text:p text:style-name="pCell">${xmlEscape(ax.libelle)}</text:p></table:table-cell>
        <table:table-cell table:style-name="ceSynMoy" table:formula="${fStr}" office:value-type="float" office:value="${numVal.toFixed(2)}"><text:p text:style-name="pScale">${numVal.toFixed(2)}</text:p></table:table-cell>
        <table:table-cell table:number-columns-repeated="${totalColsSyn - 2}"/>
      </table:table-row>`,
    );
    curRow += 1;
  }
  const pyrEndRow = curRow - 1;
  const pyrCatRange = `SYNTHESE.A${pyrStartRow}:SYNTHESE.A${pyrEndRow}`;
  const pyrValRange = `SYNTHESE.B${pyrStartRow}:SYNTHESE.B${pyrEndRow}`;

  const chartAnchorY = (curRow * 0.52).toFixed(2);
  const shapesXml = `<table:shapes>
    <draw:frame draw:z-index="0" draw:style-name="grChart" svg:width="9.2cm" svg:height="6.2cm" svg:x="5.6cm" svg:y="${chartAnchorY}cm">
      <draw:object draw:notify-on-update-of-ranges="${pyrCatRange} ${pyrValRange}" xlink:href="./Object 1" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>
    </draw:frame>
  </table:shapes>`;

  const syntheseXml = `<table:table table:name="SYNTHESE" table:style-name="ta1">
    ${shapesXml}
    <table:table-column table:style-name="coSynCrit"/>
    <table:table-column table:style-name="coSynEv" table:number-columns-repeated="${nbEv}"/>
    <table:table-column table:style-name="coSynMoy" table:number-columns-repeated="2"/>
    ${synRows.join("\n")}
  </table:table>`;

  const contentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" office:version="1.2">
  <office:font-face-decls>
    <style:font-face style:name="Liberation Sans" svg:font-family="&apos;Liberation Sans&apos;" style:font-family-generic="swiss" style:font-pitch="variable"/>
  </office:font-face-decls>
  <office:automatic-styles>
    <style:style style:name="ta1" style:family="table"><style:table-properties table:display="true"/></style:style>
    <style:style style:name="grImg" style:family="graphic"><style:graphic-properties draw:stroke="none" draw:fill="none"/></style:style>
    <style:style style:name="grChart" style:family="graphic"><style:graphic-properties draw:stroke="solid" svg:stroke-color="#cbd5e1" draw:fill="solid" draw:fill-color="#ffffff"/></style:style>
    <style:style style:name="coSynCrit" style:family="table-column"><style:table-column-properties style:column-width="6.8cm"/></style:style>
    <style:style style:name="coSynEv" style:family="table-column"><style:table-column-properties style:column-width="2.0cm"/></style:style>
    <style:style style:name="coSynMoy" style:family="table-column"><style:table-column-properties style:column-width="2.2cm"/></style:style>
    <style:style style:name="coEvCrit" style:family="table-column"><style:table-column-properties style:column-width="6.8cm"/></style:style>
    <style:style style:name="coEvNote" style:family="table-column"><style:table-column-properties style:column-width="1.1cm"/></style:style>
    <style:style style:name="coEvObs" style:family="table-column"><style:table-column-properties style:column-width="3.6cm"/></style:style>
    <style:style style:name="roHdr" style:family="table-row"><style:table-row-properties style:row-height="0.95cm"/></style:style>
    <style:style style:name="roSpace" style:family="table-row"><style:table-row-properties style:row-height="0.35cm"/></style:style>
    <style:style style:name="roSec" style:family="table-row"><style:table-row-properties style:row-height="0.62cm"/></style:style>
    <style:style style:name="roScale" style:family="table-row"><style:table-row-properties style:row-height="0.58cm"/></style:style>
    <style:style style:name="roCrit" style:family="table-row"><style:table-row-properties style:min-row-height="0.62cm" style:use-optimal-row-height="true"/></style:style>
    <style:style style:name="roRem" style:family="table-row"><style:table-row-properties style:min-row-height="0.8cm" style:use-optimal-row-height="true"/></style:style>
    <style:style style:name="ceBanner" style:family="table-cell"><style:table-cell-properties fo:background-color="${cFe.couleurs.bandeau}" fo:border="none" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceBannerSub" style:family="table-cell"><style:table-cell-properties fo:background-color="${cFe.couleurs.bandeau}" fo:border="0.5pt solid #1e293b" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceMoyGen" style:family="table-cell"><style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #1e293b" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceSec" style:family="table-cell"><style:table-cell-properties fo:background-color="${cFe.couleurs.section}" fo:border="0.74pt solid #000000" fo:padding="0.1cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceSecMoy" style:family="table-cell"><style:table-cell-properties fo:background-color="#dbeafe" fo:border="0.74pt solid #000000" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceColHdr" style:family="table-cell"><style:table-cell-properties fo:background-color="#f1f5f9" fo:border="0.74pt solid #334155" fo:padding="0.08cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceColHdrCenter" style:family="table-cell"><style:table-cell-properties fo:background-color="#f1f5f9" fo:border="0.74pt solid #334155" fo:padding="0.08cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceScale" style:family="table-cell"><style:table-cell-properties fo:background-color="#f8fafc" fo:border="0.74pt solid #334155" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceCrit" style:family="table-cell"><style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #334155" fo:padding="0.1cm" fo:wrap-option="wrap" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceCritEmpty" style:family="table-cell"><style:table-cell-properties fo:background-color="#f8fafc" fo:border="0.74pt solid #334155" fo:padding="0.1cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceNote" style:family="table-cell"><style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #334155" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceObs" style:family="table-cell"><style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #334155" fo:padding="0.08cm" fo:wrap-option="wrap" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceRemLbl" style:family="table-cell"><style:table-cell-properties fo:background-color="#f1f5f9" fo:border="0.74pt solid #334155" fo:padding="0.08cm" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceRemVal" style:family="table-cell"><style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #334155" fo:padding="0.08cm" fo:wrap-option="wrap" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceSynVal" style:family="table-cell"><style:table-cell-properties fo:background-color="#ffffff" fo:border="0.74pt solid #334155" style:vertical-align="middle"/></style:style>
    <style:style style:name="ceSynMoy" style:family="table-cell"><style:table-cell-properties fo:background-color="#f1f5f9" fo:border="0.74pt solid #334155" style:vertical-align="middle"/></style:style>
    <style:style style:name="pBanner" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="14pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="pBannerSub" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="11pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="pBannerRight" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="pBannerSmall" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="8.5pt" fo:font-weight="bold" fo:color="#e2e8f0"/></style:style>
    <style:style style:name="pMoyGen" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="pSec" style:family="paragraph"><style:paragraph-properties fo:text-align="start"/><style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#ffffff"/></style:style>
    <style:style style:name="pSecMoy" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#1e3a8a"/></style:style>
    <style:style style:name="pHdr" style:family="paragraph"><style:paragraph-properties fo:text-align="start"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="pScale" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#0f172a"/></style:style>
    <style:style style:name="pX" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/><style:text-properties fo:font-size="10pt" fo:font-weight="bold" fo:color="#1d4ed8"/></style:style>
    <style:style style:name="pCell" style:family="paragraph"><style:paragraph-properties fo:text-align="start"/><style:text-properties fo:font-size="9pt" fo:color="#0f172a"/></style:style>
    <style:style style:name="pCellSmall" style:family="paragraph"><style:paragraph-properties fo:text-align="start"/><style:text-properties fo:font-size="8.5pt" fo:font-style="italic" fo:color="#64748b"/></style:style>
  </office:automatic-styles>
  <office:body>
    <office:spreadsheet>
      ${syntheseXml}
      ${feuilles.map(construireFeuilleEvaluateur).join("\n")}
    </office:spreadsheet>
  </office:body>
</office:document-content>`;

  const chartContentXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:chart="urn:oasis:names:tc:opendocument:xmlns:chart:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" office:version="1.2">
  <office:automatic-styles>
    <style:style style:name="chPlot" style:family="chart"><style:chart-properties chart:include-hidden-cells="false" chart:treat-empty-cells="leave-gap"/></style:style>
    <style:style style:name="chAxisX" style:family="chart"><style:chart-properties chart:display-label="true"/><style:text-properties fo:font-size="8pt" fo:font-weight="bold"/></style:style>
    <style:style style:name="chAxisY" style:family="chart"><style:chart-properties chart:display-label="true" chart:minimum="0" chart:maximum="5" chart:origin="0" chart:interval-major="1"/><style:text-properties fo:font-size="7pt"/></style:style>
    <style:style style:name="chGrid" style:family="chart"><style:graphic-properties svg:stroke-color="#cbd5e1"/></style:style>
    <style:style style:name="chSeries" style:family="chart"><style:graphic-properties draw:fill-color="${cFe.couleurs.radarRemplissage}" draw:opacity="60%" svg:stroke-color="${cFe.couleurs.radarContour}" draw:stroke="solid"/></style:style>
  </office:automatic-styles>
  <office:body>
    <office:chart>
      <chart:chart svg:width="9.2cm" svg:height="6.2cm" xlink:href=".." xlink:type="simple" chart:class="chart:filled-radar">
        <chart:title chart:style-name="chAxisX"><text:p>Pyramide des statistiques</text:p></chart:title>
        <chart:plot-area chart:style-name="chPlot" svg:x="1.1cm" svg:y="0.8cm" svg:width="6.8cm" svg:height="4.8cm">
          <chart:axis chart:dimension="x" chart:name="primary-x" chart:style-name="chAxisX">
            <chart:categories table:cell-range-address="${pyrCatRange}"/>
            <chart:grid chart:style-name="chGrid" chart:class="major"/>
          </chart:axis>
          <chart:axis chart:dimension="y" chart:name="primary-y" chart:style-name="chAxisY"/>
          <chart:series chart:style-name="chSeries" chart:values-cell-range-address="${pyrValRange}" chart:class="chart:filled-radar">
            <chart:data-point chart:repeated="3"/>
          </chart:series>
        </chart:plot-area>
        <table:table table:name="local-table">
          <table:table-header-columns><table:table-column/></table:table-header-columns>
          <table:table-columns><table:table-column/></table:table-columns>
          <table:table-header-rows>
            <table:table-row><table:table-cell/><table:table-cell office:value-type="string"><text:p>Moyenne</text:p></table:table-cell></table:table-row>
          </table:table-header-rows>
          <table:table-rows>
            ${axesPyr
              .map(
                (ax) =>
                  `<table:table-row><table:table-cell office:value-type="string"><text:p>${ax.libelle}</text:p></table:table-cell><table:table-cell office:value-type="float" office:value="${(ax.val ?? 0).toFixed(2)}"><text:p>${(ax.val ?? 0).toFixed(2)}</text:p></table:table-cell></table:table-row>`,
              )
              .join("")}
          </table:table-rows>
        </table:table>
      </chart:chart>
    </office:chart>
  </office:body>
</office:document-content>`;

  const chartStylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2"><office:styles/></office:document-styles>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.2">
  <office:meta>
    <dc:title>${xmlEscape(cFe.titre)} — ${xmlEscape(fe.nomProjet)}</dc:title>
    <meta:generator>${xmlEscape(cfg.identite.nomApplication)} FE ODS 1.2</meta:generator>
    <dc:date>${xmlEscape(fe.dateGeneration)}T08:00:00</dc:date>
  </office:meta>
</office:document-meta>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
  <office:styles>
    <style:default-style style:family="table-cell">
      <style:text-properties style:font-name="Liberation Sans" fo:font-size="9pt"/>
    </style:default-style>
  </office:styles>
</office:document-styles>`;

  const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${mimetype}"/>
  <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="Object 1/" manifest:media-type="application/vnd.oasis.opendocument.chart"/>
  <manifest:file-entry manifest:full-path="Object 1/content.xml" manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="Object 1/styles.xml" manifest:media-type="text/xml"/>${
    logoImg ? `\n  <manifest:file-entry manifest:full-path="${logoHref}" manifest:media-type="${logoImg.mime}"/>` : ""
  }
</manifest:manifest>`;

  const enc = new TextEncoder();
  const entries: EntreeZip[] = [
    { name: "mimetype", data: enc.encode(mimetype), compress: false },
    { name: "META-INF/manifest.xml", data: enc.encode(manifestXml), compress: true },
    { name: "meta.xml", data: enc.encode(metaXml), compress: true },
    { name: "styles.xml", data: enc.encode(stylesXml), compress: true },
    { name: "content.xml", data: enc.encode(contentXml), compress: true },
    { name: "Object 1/content.xml", data: enc.encode(chartContentXml), compress: true },
    { name: "Object 1/styles.xml", data: enc.encode(chartStylesXml), compress: true },
  ];
  if (logoImg) {
    entries.push({ name: logoHref, data: logoImg.data, compress: false });
  }
  return construireZip(entries);
}
