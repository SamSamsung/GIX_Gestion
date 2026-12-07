import { NextResponse } from "next/server";
import { aujourdhuiISO } from "@/lib/dates";
import { AccesRefuseError, getSession } from "@/server/access/session";
import { exporterSuiviJson } from "@/server/services/departement";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ erreur: "Authentification requise." }, { status: 401 });
  }
  try {
    const donnees = await exporterSuiviJson(session);
    const nom = `gix-suivi-projets-${aujourdhuiISO()}.json`;
    return new NextResponse(JSON.stringify(donnees, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nom}"`,
      },
    });
  } catch (e) {
    if (e instanceof AccesRefuseError) {
      return NextResponse.json({ erreur: e.message }, { status: 403 });
    }
    throw e;
  }
}
