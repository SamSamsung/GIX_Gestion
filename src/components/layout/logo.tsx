import { FolderKanban } from "lucide-react";
import { CONFIG_ORGANISATION } from "@/config/organisation";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 font-semibold tracking-tight text-foreground">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <FolderKanban className="size-4" aria-hidden />
      </span>
      {CONFIG_ORGANISATION.identite.nomApplication}
    </span>
  );
}
