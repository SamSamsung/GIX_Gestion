"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerSession } from "@/server/access/session";
import { getRepositories } from "@/server/data";
import { marquerNotificationLue, marquerToutesLues } from "@/server/services/notifications";

/** Ouvre une notification : la marque lue puis redirige vers son lien (interne uniquement). */
export async function actionOuvrirNotification(f: FormData): Promise<void> {
  const session = await exigerSession();
  const id = String(f.get("id") ?? "");
  await marquerNotificationLue(session, id);
  const n = await getRepositories().notifications.trouverParId(id);
  revalidatePath("/", "layout");
  const lien = n?.lien;
  redirect(lien && lien.startsWith("/") && !lien.startsWith("//") ? lien : "/notifications");
}

export async function actionToutMarquerLu(): Promise<void> {
  const session = await exigerSession();
  await marquerToutesLues(session);
  revalidatePath("/", "layout");
}
