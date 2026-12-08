import { NextResponse } from "next/server";
import { z } from "zod";
import { TypeDocumentGenere } from "@/domain";
import type { DocumentModele } from "@/lib/documents/types";
import { getSession } from "@/server/access/session";
import { genererOdt } from "@/server/documents/generer-odt";
import { genererStbOds } from "@/server/documents/generer-ods";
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
    if (!doc.stbOfficiel) {
      return NextResponse.json({ erreur: "L'export LibreOffice (.ods) est réservé au modèle STB." }, { status: 400 });
    }
    const bytes = genererStbOds(doc.stbOfficiel, doc.celluleId);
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
