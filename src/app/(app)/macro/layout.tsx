import type { ReactNode } from "react";
import { autoriser } from "@/domain";
import { exigerSession } from "@/server/access/session";
import { BarreDepartement } from "@/components/macro/barre-departement";

export default async function LayoutMacro({ children }: { children: ReactNode }) {
  const session = await exigerSession();
  const peutEditer = autoriser(session.contexte, "programme.gerer", {}).autorise;
  return (
    <>
      <BarreDepartement peutEditer={peutEditer} />
      {children}
    </>
  );
}
