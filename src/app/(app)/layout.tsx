import { AppShell } from "@/components/layout/app-shell";
import { exigerSession } from "@/server/access/session";
import { compterNonLues } from "@/server/services/notifications";
import { declencherRelancesSiNecessaire } from "@/server/services/relances";

/** Toutes les pages de ce groupe exigent une session (contrôle serveur). */
export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const session = await exigerSession();
  await declencherRelancesSiNecessaire();
  const nonLues = await compterNonLues(session);
  return (
    <AppShell utilisateur={session.utilisateur} contexte={session.contexte} nonLues={nonLues}>
      {children}
    </AppShell>
  );
}
