import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "GIX Gestion", template: "%s · GIX Gestion" },
  description: "Gestion de projet interne",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
