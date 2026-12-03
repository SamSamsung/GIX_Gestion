import { Construction } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/** Écran réservé à une étape de livraison ultérieure (accès déjà contrôlé). */
export function EnPreparation({ etape, contenu }: { etape: number; contenu: string[] }) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-start gap-3 sm:flex-row">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
          <Construction className="size-5 text-muted-foreground" aria-hidden />
        </span>
        <div>
          <p className="font-medium">Écran prévu à l&apos;étape {etape}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Votre accès à cet écran est déjà vérifié côté serveur. Il contiendra :
          </p>
          <ul className="mt-2 list-disc pl-5 text-sm text-muted-foreground">
            {contenu.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
