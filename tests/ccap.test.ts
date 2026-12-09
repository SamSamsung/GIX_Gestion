import { describe, expect, it } from "vitest";
import { creerContenuCCAPVide, type DossierParcours } from "@/domain";
import {
  dateEnLettres,
  dureeEnLettres,
  formaterEuros,
  lireMontantEuros,
  montantEnLettres,
  nombreEnLettres,
  resoudreCCAP,
  texteSegments,
} from "@/lib/documents/ccap";
import { construireDocumentCCAP } from "@/lib/documents/templates";
import { obtenirParcoursProjet } from "@/server/services/parcours";
import { reinitialiserDonnees, sessionDe } from "./aide-session";

async function parcoursDeBase(): Promise<DossierParcours> {
  const repos = reinitialiserDonnees();
  const session = await sessionDe(repos, "usr_suiv_data");
  return (await obtenirParcoursProjet(session, "prj_crm")).parcours;
}

const texteArticle = (doc: ReturnType<typeof resoudreCCAP>, n: number) => {
  const a = doc.articles[n - 1]!;
  const blocs = [...a.blocs, ...a.sousArticles.flatMap((s) => s.blocs)];
  return blocs
    .map((b) =>
      b.type === "p"
        ? texteSegments(b.segments)
        : b.type === "puces" || b.type === "numeros"
          ? b.items.map(texteSegments).join("\n")
          : b.type === "tableau"
            ? b.lignes.map((l) => l.join(" | ")).join("\n")
            : "",
    )
    .join("\n");
};

describe("CCAP — nombres et montants en toutes lettres", () => {
  it("respecte l'orthographe traditionnelle", () => {
    expect(nombreEnLettres(80)).toBe("quatre-vingts");
    expect(nombreEnLettres(81)).toBe("quatre-vingt-un");
    expect(nombreEnLettres(71)).toBe("soixante et onze");
    expect(nombreEnLettres(21)).toBe("vingt et un");
    expect(nombreEnLettres(200)).toBe("deux cents");
    expect(nombreEnLettres(200_000)).toBe("deux cent mille");
    expect(nombreEnLettres(1000)).toBe("mille");
    expect(nombreEnLettres(111_064)).toBe("cent onze mille soixante-quatre");
    expect(nombreEnLettres(133_277)).toBe("cent trente-trois mille deux cent soixante-dix-sept");
    expect(nombreEnLettres(2_000_000)).toBe("deux millions");
  });

  it("écrit les montants en euros et centimes", () => {
    expect(montantEnLettres(11_106_480)).toBe("cent onze mille soixante-quatre euros et quatre-vingts centimes");
    expect(montantEnLettres(100)).toBe("un euro");
    expect(montantEnLettres(200_000_000)).toBe("deux millions d’euros");
    expect(formaterEuros(11_106_480)).toBe("111 064,80 €");
    expect(lireMontantEuros("111 064,80")).toBe(11_106_480);
    expect(lireMontantEuros("111064.8 €")).toBe(11_106_480);
    expect(lireMontantEuros("abc")).toBeNull();
    expect(dureeEnLettres("30", "jours")).toBe("trente (30) jours");
    expect(dateEnLettres("09/09/2026")).toBe("9 septembre 2026");
    expect(dateEnLettres("2026-01-01")).toBe("1 janvier 2026");
  });
});

describe("CCAP — résolution du document", () => {
  it("produit 24 articles, pré-remplit ce qui est connu et marque le reste à compléter", async () => {
    const parcours = await parcoursDeBase();
    const doc = resoudreCCAP({ projetNom: "Silent Food", projetCode: "CRM", parcours, dateReference: "2026-12-09" });
    expect(doc.articles).toHaveLength(24);
    expect(doc.articles.map((a) => a.id)[23]).toBe("art-24");
    expect(doc.titreProjet).toBe("SILENT FOOD");
    // Article 3 : informations de facturation à la main de la SA
    const art3 = doc.articles[2]!.blocs.flatMap((b) => (b.type === "puces" ? b.items.flat() : b.type === "p" ? b.segments : []));
    expect(art3.some((s) => s.manquant)).toBe(true);
    // Aucun crochet ni repère « [À compléter] » dans le document
    const tout = doc.articles.map((a) => texteArticle(doc, a.numero)).join("\n") + doc.numeroMarche;
    expect(tout).not.toMatch(/\[|\]/);
    // Article 8 : délai de paiement par défaut
    expect(texteArticle(doc, 8)).toContain("trente (30) jours");
  });

  it("applique la saisie de la SA et calcule le TTC", async () => {
    const base = await parcoursDeBase();
    const parcours: DossierParcours = {
      ...base,
      ccap: {
        ...base.ccap,
        redaction: {
          ...creerContenuCCAPVide(),
          siret: "123 456 789 00012",
          montantHT: "111 064,80",
          echeancier: [
            { id: "e1", libelle: "Notification", montantHT: "50 000" },
            { id: "e2", libelle: "Solde", montantHT: "61 064,80" },
          ],
          garantieMois: "24",
          procedurePassation: "Procédure adaptée (article R2123-1 du Code de la commande publique)",
          jalons: [
            { id: "j1", delai: "2", unite: "mois", intitule: "Poste 1 : prototype" },
            { id: "j2", delai: "1", unite: "semaines", intitule: "Réunion de lancement" },
            { id: "j3", delai: "30", unite: "semaines", intitule: "Poste 2 : livraison" },
          ],
          listes: { resultats: "Patrons\nGabarits" },
          avance: "oui",
        },
      },
    };
    const doc = resoudreCCAP({ projetNom: "Silent Food", projetCode: "CRM", parcours });
    expect(texteArticle(doc, 3)).toContain("123 456 789 00012");
    const art6 = texteArticle(doc, 6);
    expect(art6).toContain("cent onze mille soixante-quatre euros et quatre-vingts centimes hors taxes (111 064,80 € HT)");
    expect(art6).toContain("(133 277,76 € TTC)");
    expect(texteArticle(doc, 8)).toContain("Total | 111 064,80 €");
    expect(texteArticle(doc, 15)).toContain("vingt-quatre (24) mois");
    expect(doc.procedurePassation).toContain("R2123-1");
    const art7 = texteArticle(doc, 7);
    expect(art7).toContain("T0 + 2 mois – Poste 1 : prototype");
    expect(art7).toContain("T0 + 1 semaine – Réunion de lancement");
    // 30 semaines ≈ 6,9 mois → durée arrondie au mois supérieur
    expect(art7).toContain("sept (7) mois");
    expect(texteArticle(doc, 14)).toContain("Patrons ;\nGabarits.");
    const cases = doc.articles[23]!.sousArticles[0]!.blocs.filter((b) => b.type === "cases");
    expect(cases.map((c) => (c.type === "cases" ? c.valeur : null))).toEqual(["oui", null]);
  });

  it("alimente le document modèle (aperçu, ODT, PDF)", async () => {
    const parcours = await parcoursDeBase();
    const doc = construireDocumentCCAP({ projetNom: "Silent Food", projetCode: "CRM", celluleNom: "Data" }, parcours);
    expect(doc.ccapOfficiel?.articles).toHaveLength(24);
    expect(doc.sections).toHaveLength(24);
  });
});

describe("CCAP — enregistrement par la SA", () => {
  it("enregistre la rédaction structurée sans exiger les anciens champs libres", async () => {
    const { enregistrerCCAPParSA } = await import("@/server/services/parcours");
    const repos = reinitialiserDonnees();
    const sa = await sessionDe(repos, "usr_admin_srv");
    await enregistrerCCAPParSA(sa, "prj_cloud", {
      clausesAdministratives: "",
      penalitesRetard: "",
      modalitesPaiement: "",
      garantiesAssurances: "",
      redaction: { ...creerContenuCCAPVide(), siret: "123 456 789 00012", avance: "non" },
    });
    const vue = await obtenirParcoursProjet(sa, "prj_cloud");
    expect(vue.parcours.ccap.redaction?.siret).toBe("123 456 789 00012");
    expect(vue.parcours.statutAdmin).toBe("CCAP_REDIGE");
  });

  it("refuse toujours un CCAP sans rédaction ni clauses", async () => {
    const { enregistrerCCAPParSA } = await import("@/server/services/parcours");
    const repos = reinitialiserDonnees();
    const sa = await sessionDe(repos, "usr_admin_srv");
    await expect(
      enregistrerCCAPParSA(sa, "prj_cloud", { clausesAdministratives: "", penalitesRetard: "", modalitesPaiement: "", garantiesAssurances: "" }),
    ).rejects.toThrow();
  });
});
