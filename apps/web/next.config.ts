import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // « Offices » est devenu « Spaces » et « My Space » est devenu « Personal » : les anciens
  // liens (favoris, emails, notifications déjà envoyées) doivent continuer de marcher.
  async redirects() {
    return [
      { source: "/offices", destination: "/spaces", permanent: true },
      { source: "/offices/:path*", destination: "/spaces/:path*", permanent: true },
      { source: "/my-space", destination: "/personal", permanent: true },
      { source: "/claude", destination: "/ai", permanent: true },
      { source: "/docs/offices", destination: "/docs/spaces", permanent: true },
      { source: "/fr/docs/offices", destination: "/fr/docs/spaces", permanent: true },
    ];
  },
};

export default nextConfig;
