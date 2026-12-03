import { NextResponse, type NextRequest } from "next/server";

/**
 * Vérification OPTIMISTE : sans cookie de session, on renvoie vers la
 * connexion sans exécuter la page. La vraie vérification (signature,
 * utilisateur actif, droits) est faite côté serveur dans chaque page/service.
 * TODO: brancher SSO interne — adapter le nom du cookie / la redirection SSO.
 */
const NOM_COOKIE_SESSION = "gix_session";
const PUBLIQUES = ["/connexion", "/acces-refuse"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIQUES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (!request.cookies.has(NOM_COOKIE_SESSION)) {
    return NextResponse.redirect(new URL("/connexion", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico)$).*)"],
};
