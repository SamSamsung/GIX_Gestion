import type { Metadata } from "next";
import { CONFIG_ORGANISATION } from "@/config/organisation";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: CONFIG_ORGANISATION.identite.nomApplication,
    template: `%s · ${CONFIG_ORGANISATION.identite.nomApplication}`,
  },
  description: "Gestion de projet interne",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
