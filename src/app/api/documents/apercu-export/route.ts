import { NextResponse } from "next/server";
import { z } from "zod";
import { TypeDocumentGenere } from "@/domain";
import type { DocumentModele } from "@/lib/documents/types";
import { getSession } from "@/server/access/session";
import { genererOdt } from "@/server/documents/generer-odt";
import { genererStbOds } from "@/server/documents/generer-ods";
import { genererFeOds } from "@/server/documents/generer-fe-ods";
import { genererPdf } from "@/server/documents/generer-pdf";

export const dynamic = "force-dynamic";

const schemaChamp = z.object({
  label: z.string(),
  valeur: z.string(),
});

const schemaSection = z.object({
  titre: z.string(),
  paragraphes: z.array(z.string()).optional(),
  champs: z.array(schemaChamp).optional(),
  tableau: z
    .object({
      entetes: z.array(z.string()),
      lignes: z.array(z.array(z.string())),
    })
    .optional(),
});

const schemaStbOfficiel = z.object({
  nomProjet: z.string(),
  dateEmission: z.string(),
  delai: z.string(),
  priorite: z.string(),
  budget: z.string(),
  division: z.string(),
  specialite: z.string(),
  poc: z.string(),
  casUsage: z.string(),
  contraintes: z.string(),
  developpementP1: z.string(),
  developpementP2: z.string(),
  developpementP3: z.string(),
  divers: z.string(),
});

const schemaCdcOfficiel = z.object({
  nomProjet: z.string(),
  objet: z.string(),
  justificationBesoin: z.string(),
  anneeNotificationMarche: z.string(),
  modifications: z.array(
    z.object({
      indiceDate: z.string(),
      descriptif: z.string(),
      partiesConcernees: z.string(),
    }),
  ),
  documentsReference: z.array(z.string()),
  sigles: z.array(
    z.object({
      sigle: z.string(),
      signification: z.string(),
    }),
  ),
  contexteBesoin: z.string(),
  correspondants: z.string(),
  rubriquesExigences: z.array(
    z.object({
      titre: z.string(),
      exigences: z.array(
        z.object({
          priorite: z.enum(["P", "S"]),
          description: z.string(),
        }),
      ),
    }),
  ),
  annexeSchemaDescription: z.string(),
  annexeSchemaImageDataUrl: z.string().max(2_500_000).nullable(),
  annexePlanningPhases: z.array(
    z.object({
      titre: z.string(),
      description: z.string(),
    }),
  ),
  signataires: z
    .array(
      z.object({
        lieuDate: z.string(),
        titre: z.string(),
        nom: z.string(),
        fonction: z.string(),
      }),
    )
    .optional(),
});

const schemaSignataireExport = z.object({
  lieuDate: z.string(),
  titre: z.string(),
  nom: z.string(),
  fonction: z.string(),
});

const schemaBloc = z.discriminatedUnion("type", [
  z.object({ type: z.literal("paragraphe"), texte: z.string() }),
  z.object({ type: z.literal("intertitre"), texte: z.string() }),
  z.object({ type: z.literal("puces"), elements: z.array(z.string()) }),
  z.object({
    type: z.literal("libelle"),
    libelle: z.string(),
    texte: z.string(),
    puce: z.boolean().optional(),
    retrait: z.boolean().optional(),
  }),
  z.object({ type: z.literal("exigence"), code: z.string(), priorite: z.enum(["P", "S"]), description: z.string() }),
  z.object({
    type: z.literal("tableau"),
    entetes: z.array(z.string()),
    largeurs: z.array(z.number()),
    lignes: z.array(z.array(z.string())),
    lignesMin: z.number().optional(),
  }),
  z.object({ type: z.literal("image"), dataUrl: z.string().max(2_500_000), alt: z.string() }),
]);

const schemaContractuel = z.object({
  intitule: z.string(),
  nomProjet: z.string(),
  objet: z.string(),
  justificationBesoin: z.string(),
  anneeNotificationMarche: z.string(),
  modifications: z.array(
    z.object({ indiceDate: z.string(), descriptif: z.string(), partiesConcernees: z.string() }),
  ),
  sections: z.array(
    z.object({
      titre: z.string(),
      blocs: z.array(schemaBloc),
      sousSections: z.array(z.object({ titre: z.string(), blocs: z.array(schemaBloc) })).optional(),
    }),
  ),
  mentionApprobation: z.string(),
  signataires: z.array(schemaSignataireExport),
  piedDePage: z.string().optional(),
});

const schemaFdp = z.object({
  photoDataUrl: z.string().max(2_500_000).nullable(),
  identification: z.object({
    nomMateriel: z.string(),
    reference: z.string(),
    version: z.string(),
    categorie: z.string(),
    numeroRapport: z.string(),
  }),
  statut: z.enum(["VALIDE", "SOUS_CONDITIONS", "NON_RECOMMANDE", "EN_EVALUATION"]),
  fabricant: z.object({ nom: z.string(), pays: z.string(), site: z.string(), garantie: z.string(), support: z.string() }),
  contact: z.object({
    distributeur: z.string(),
    site: z.string(),
    nom: z.string(),
    fonction: z.string(),
    telephone: z.string(),
    email: z.string(),
  }),
  domaines: z.array(z.string()),
  presentation: z.string(),
  caracteristiques: z.array(z.string()),
  evaluations: z.array(z.object({ critere: z.string(), note: z.number().nullable(), commentaire: z.string() })),
  prix: z.object({ montant: z.string(), commentaire: z.string() }),
  pointsForts: z.array(z.string()),
  limites: z.array(z.string()),
  conditionsEmploi: z.array(z.string()),
  retourOperateurs: z.string(),
  avisCellule: z.string(),
  documents: z.object({ noticeUtilisateur: z.string(), rapportEssais: z.string(), autres: z.array(z.string()) }),
  misAJourLe: z.string(),
});

const schemaCategorieEval = z.enum(["INSTALLATION", "ERGONOMIE", "PERFORMANCE", "ROBUSTESSE"]);

const schemaPeOfficiel = z.object({
  numeroDocument: z.string(),
  titreEvaluation: z.string(),
  auteur: z.string(),
  nomProjet: z.string(),
  nomProduit: z.string(),
  fabricant: z.string(),
  referencesProduit: z.string(),
  versionTestee: z.string(),
  dateEssais: z.string(),
  testeurs: z.string(),
  photos: z.array(
    z.object({
      id: z.string().optional(),
      nom: z.string(),
      dataUrl: z.string().max(2_500_000),
      legende: z.string(),
      principale: z.boolean(),
    }),
  ),
  evolutions: z.array(z.object({ edition: z.string(), date: z.string(), nature: z.string() })),
  destinatairesExternes: z.array(z.string()),
  destinatairesInternes: z.array(z.string()),
  referencesDoc: z.array(z.string()),
  abreviations: z.array(z.object({ sigle: z.string(), signification: z.string() })),
  contexteGeneral: z.string(),
  descriptionMateriel: z.string(),
  configurations: z.array(z.object({ numero: z.string(), produit: z.string(), nom: z.string() })),
  objectifGeneral: z.string(),
  criteresParCategorie: z.array(
    z.object({
      categorie: schemaCategorieEval,
      libelle: z.string(),
      titrePe: z.string(),
      description: z.string(),
      criteres: z.array(
        z.object({
          intitule: z.string(),
          methodologie: z.string(),
          configuration: z.string(),
          mesures: z.string(),
          materielNecessaire: z.string(),
        }),
      ),
    }),
  ),
  objectifsCalendaires: z.string(),
  contraintesChronologiques: z.string(),
  conventionPreuve: z.string(),
  annexesTexte: z.string(),
});

const schemaFeOfficiel = z.object({
  nomProjet: z.string(),
  nomProduit: z.string(),
  numeroDocument: z.string(),
  dateGeneration: z.string(),
  nbRepondantsOperateurs: z.number(),
  tauxRecommandation: z.number().nullable(),
  moyenneGenerale: z.number().nullable(),
  pyramide: z.object({
    ergonomie: z.number().nullable(),
    performance: z.number().nullable(),
    robustesse: z.number().nullable(),
  }),
  evaluateurs: z.array(
    z.object({
      cle: z.string(),
      estCellule: z.boolean(),
      onglet: z.string(),
      trigramme: z.string(),
      nom: z.string(),
      remarquesParCategorie: z.record(z.string(), z.string()).default({}),
    }),
  ),
  categories: z.array(
    z.object({
      categorie: schemaCategorieEval,
      titreFe: z.string(),
      moyenne: z.number().nullable(),
      criteres: z.array(
        z.object({
          id: z.string(),
          intitule: z.string(),
          noteCellule: z.number().nullable(),
          notesParEvaluateur: z.array(z.number().nullable()),
          observationsParEvaluateur: z.array(z.string()),
          moyenne: z.number().nullable(),
        }),
      ),
    }),
  ),
});

const schemaSegmentCcap = z.object({
  t: z.string().max(4000),
  manquant: z.boolean().optional(),
  gras: z.boolean().optional(),
  italique: z.boolean().optional(),
});
const schemaBlocCcap = z.discriminatedUnion("type", [
  z.object({ type: z.literal("p"), segments: z.array(schemaSegmentCcap).max(200), retrait: z.boolean().optional(), italique: z.boolean().optional() }),
  z.object({ type: z.literal("puces"), items: z.array(z.array(schemaSegmentCcap).max(200)).max(200) }),
  z.object({ type: z.literal("numeros"), items: z.array(z.array(schemaSegmentCcap).max(200)).max(200) }),
  z.object({
    type: z.literal("tableau"),
    entetes: z.array(z.string().max(500)).max(10).nullable(),
    largeurs: z.array(z.number()).max(10),
    lignes: z.array(z.array(z.string().max(2000)).max(10)).max(200),
    alignDroite: z.array(z.number()).max(10).optional(),
    derniereLigneGras: z.boolean().optional(),
  }),
  z.object({ type: z.literal("cases"), valeur: z.enum(["oui", "non"]).nullable() }),
]);
const schemaCcapOfficiel = z.object({
  numeroMarche: z.string().max(500),
  titreProjet: z.string().max(1000),
  procedurePassation: z.string().max(2000),
  annexes: z.array(z.object({ intitule: z.string().max(200), libelle: z.array(schemaSegmentCcap).max(50) })).max(50),
  articles: z
    .array(
      z.object({
        numero: z.number(),
        id: z.string().max(50),
        titre: z.string().max(500),
        blocs: z.array(schemaBlocCcap).max(200),
        sousArticles: z
          .array(z.object({ numero: z.string().max(20), titre: z.string().max(500), blocs: z.array(schemaBlocCcap).max(200) }))
          .max(50),
      }),
    )
    .max(60),
});

const schemaReOfficiel = z.object({
  nomProjet: z.string(),
  auteur: z.string(),
  numeroDocument: z.string(),
  titreEvaluation: z.string(),
  evolutions: z.array(z.object({ edition: z.string(), date: z.string(), nature: z.string() })),
  nomProduit: z.string(),
  photos: z.array(z.object({ dataUrl: z.string(), nom: z.string(), legende: z.string(), principale: z.boolean() })),
  fabricant: z.string(),
  referencesProduit: z.string(),
  versionTestee: z.string(),
  dateEssais: z.string(),
  testeurs: z.string(),
  destinatairesExternes: z.array(z.string()),
  destinatairesInternes: z.array(z.string()),
  referencesDoc: z.array(z.string()),
  abreviations: z.array(z.object({ sigle: z.string(), signification: z.string() })),
  contexteGeneral: z.string(),
  descriptionMateriel: z.string(),
  introductionResultats: z.string(),
  categories: z.array(
    z.object({
      categorie: schemaCategorieEval,
      titre: z.string(),
      colonneLibre: z.string(),
      description: z.string(),
      moyenne: z.number().nullable(),
      criteres: z.array(
        z.object({
          id: z.string(),
          intitule: z.string(),
          note: z.number().nullable(),
          nbNotes: z.number(),
          commentaire: z.string(),
        }),
      ),
    }),
  ),
  texteFournisseur: z.string(),
  fournisseur: z.array(
    z.object({
      cle: z.enum(["nom", "adresse", "contact", "telephone", "email", "prixTTC"]),
      libelle: z.string(),
      valeur: z.string(),
    }),
  ),
  comparatifMarche: z.string(),
  comparatif: z.object({
    sansMaterielActuel: z.boolean(),
    materielActuel: z.string(),
    lignes: z.array(
      z.object({
        cle: z.string(),
        libelle: z.string(),
        actuel: z.number().nullable(),
        nouveau: z.number().nullable(),
        nouveauAuto: z.boolean(),
      }),
    ),
  }),
  synthese: z.object({
    lignes: z.array(z.object({ cle: z.string(), libelle: z.string(), note: z.number().nullable(), auto: z.boolean() })),
    noteFinale: z.number().nullable(),
  }),
  pointsForts: z.array(z.string()),
  limites: z.array(z.string()),
  preconisations: z.string(),
  decision: z.enum(["FAVORABLE", "FAVORABLE_AVEC_RESERVES", "DEFAVORABLE"]),
  justification: z.string(),
  finalise: z.boolean(),
  annexesTexte: z.string(),
  nbRepondants: z.number(),
});

const schemaBody = z.object({
  format: z.enum(["pdf", "odt", "ods"]),
  document: z.object({
    type: z.enum(Object.values(TypeDocumentGenere) as [TypeDocumentGenere, ...TypeDocumentGenere[]]),
    celluleId: z.string().optional(),
    titre: z.string().min(1),
    sousTitre: z.string(),
    reference: z.string().min(1),
    dateGeneration: z.string(),
    badgeStatut: z.string().optional(),
    avertissement: z
      .object({
        variante: z.enum(["info", "attention", "danger", "succes"]),
        titre: z.string(),
        texte: z.string(),
      })
      .optional(),
    metadonnees: z.array(schemaChamp),
    sections: z.array(schemaSection),
    piedDePage: z.string(),
    stbOfficiel: schemaStbOfficiel.optional(),
    cdcOfficiel: schemaCdcOfficiel.optional(),
    contractuel: schemaContractuel.optional(),
    fdpOfficiel: schemaFdp.optional(),
    peOfficiel: schemaPeOfficiel.optional(),
    feOfficiel: schemaFeOfficiel.optional(),
    reOfficiel: schemaReOfficiel.optional(),
    ccapOfficiel: schemaCcapOfficiel.optional(),
  }),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ erreur: "Authentification requise." }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ erreur: "Corps JSON invalide." }, { status: 400 });
  }
  const parsed = schemaBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erreur: "Format de document invalide." }, { status: 400 });
  }

  const { format, document } = parsed.data;
  const doc = document as DocumentModele;

  if (format === "ods") {
    if (!doc.stbOfficiel && !doc.feOfficiel) {
      return NextResponse.json(
        { erreur: "L'export LibreOffice (.ods) est réservé au STB et à la Fiche d'Évaluation." },
        { status: 400 },
      );
    }
    const bytes = doc.feOfficiel
      ? genererFeOds(doc.feOfficiel, doc.celluleId)
      : genererStbOds(doc.stbOfficiel!, doc.celluleId);
    const slug = doc.reference.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.oasis.opendocument.spreadsheet",
        "Content-Disposition": `attachment; filename="${slug}.ods"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const bytes = format === "odt" ? genererOdt(doc) : genererPdf(doc);
  const mime = format === "odt" ? "application/vnd.oasis.opendocument.text" : "application/pdf";
  const slug = doc.reference.toLowerCase().replace(/[^a-z0-9-]+/g, "-");

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${slug}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
}
