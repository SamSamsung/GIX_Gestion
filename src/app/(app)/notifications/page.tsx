import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { exigerPermission } from "@/server/access/session";
import { listerMesNotifications } from "@/server/services/notifications";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FUSEAU_HORAIRE, cn } from "@/lib/utils";
import { actionOuvrirNotification, actionToutMarquerLu } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: FUSEAU_HORAIRE });

export default async function PageNotifications() {
  const session = await exigerPermission("notification.lire");
  const notifications = await listerMesNotifications(session);
  const nonLues = notifications.filter((n) => !n.lue).length;

  return (
    <>
      <PageHeader
        titre="Notifications"
        description={nonLues ? `${nonLues} non lue${nonLues > 1 ? "s" : ""}` : "Tout est lu."}
        actions={
          nonLues > 0 && (
            <form action={actionToutMarquerLu}>
              <Button type="submit" variant="outline">Tout marquer comme lu</Button>
            </form>
          )
        }
      />
      {notifications.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
            <Bell className="size-6" aria-hidden /> Aucune notification.
          </CardContent>
        </Card>
      ) : (
        <Card className="py-0">
          <ul className="divide-y">
            {notifications.map((n) => (
              <li key={n.id}>
                <form action={actionOuvrirNotification}>
                  <input type="hidden" name="id" value={n.id} />
                  <button type="submit" className="flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.lue ? "bg-transparent" : "bg-primary")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm", !n.lue && "font-semibold")}>
                        {n.titre}
                        {!n.lue && <span className="sr-only"> (non lue)</span>}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{n.message}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{fmt.format(new Date(n.creeLe))}</span>
                    </span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
