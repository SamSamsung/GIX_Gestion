import { FolderKanban } from "lucide-react";

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <FolderKanban className="size-4" aria-hidden />
      </span>
      GIX Gestion
    </span>
  );
}
