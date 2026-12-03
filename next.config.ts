import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Dépôt de livrables (10 Mo max, cf. TAILLE_MAX_LIVRABLE_OCTETS) + marge pour les champs du formulaire.
    serverActions: { bodySizeLimit: "11mb" },
    proxyClientMaxBodySize: "11mb",
  },
};

export default nextConfig;
