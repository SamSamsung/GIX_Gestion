import { AppShell } from "@/components/layout/app-shell";
import { exigerSession } from "@/server/access/session";

/** Toutes les pages de ce groupe exigent une session (contrôle serveur). */
export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const { utilisateur } = await exigerSession();
  return <AppShell utilisateur={utilisateur}>{children}</AppShell>;
}
