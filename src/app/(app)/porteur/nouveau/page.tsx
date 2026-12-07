import { redirect } from "next/navigation";
import { exigerPermission } from "@/server/access/session";

export default async function PageNouveauBesoinSTB() {
  await exigerPermission("stb.creer");
  redirect("/projets/nouveau");
}
