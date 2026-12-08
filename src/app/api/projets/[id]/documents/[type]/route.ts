import { NextResponse } from "next/server";
import { TypeDocumentGenere } from "@/domain";
import { AccesRefuseError, getSession } from "@/server/access/session";
import { RegleMetierError } from "@/server/services/erreurs";
import { genererDocumentProjet } from "@/server/services/parcours";

export const dynamic = "force-dynamic";

const TYPES_VALIDES = new Set<string>(Object.values(TypeDocumentGenere));

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; type: string }> },
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ erreur: "Authentification requise." }, { status: 401 });
  }
  const { id, type } = await context.params;
  const cleType = type.toUpperCase();
  if (!TYPES_VALIDES.has(cleType)) {
    return NextResponse.json({ erreur: "Type de document inconnu." }, { status: 400 });
  }
  const url = new URL(request.url);
  const rawFormat = url.searchParams.get("format");
  const format = rawFormat === "odt" ? "odt" : rawFormat === "ods" ? "ods" : "pdf";

  try {
    const { bytes, mime, nomFichier } = await genererDocumentProjet(
      session,
      id,
      cleType as TypeDocumentGenere,
      format,
    );
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `attachment; filename="${nomFichier}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof AccesRefuseError) {
      return NextResponse.json({ erreur: e.message }, { status: 403 });
    }
    if (e instanceof RegleMetierError) {
      return NextResponse.json({ erreur: e.message }, { status: 400 });
    }
    throw e;
  }
}
