import "server-only";
import type { Id, Notification, TypeNotification } from "@/domain";
import { getRepositories } from "@/server/data";
import { AccesRefuseError, type Session } from "@/server/access/session";

export async function notifier(n: {
  destinataireId: Id;
  type: TypeNotification;
  titre: string;
  message: string;
  lien?: string | null;
}): Promise<void> {
  await getRepositories().notifications.creer({ ...n, lien: n.lien ?? null });
}

export async function listerMesNotifications(session: Session, limite = 50): Promise<Notification[]> {
  return getRepositories().notifications.lister(
    { destinataireId: session.utilisateur.id },
    { trierPar: "creeLe", ordre: "desc", limite },
  );
}

export async function compterNonLues(session: Session): Promise<number> {
  return getRepositories().notifications.compter({ destinataireId: session.utilisateur.id, lue: false });
}

export async function marquerNotificationLue(session: Session, id: Id): Promise<void> {
  const repos = getRepositories();
  const n = await repos.notifications.trouverParId(id);
  if (!n || n.destinataireId !== session.utilisateur.id) throw new AccesRefuseError("Notification introuvable.");
  await repos.notifications.marquerLue(id);
}

export async function marquerToutesLues(session: Session): Promise<void> {
  const repos = getRepositories();
  const nonLues = await repos.notifications.lister({ destinataireId: session.utilisateur.id, lue: false });
  await Promise.all(nonLues.map((n) => repos.notifications.marquerLue(n.id)));
}
