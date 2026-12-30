import type { MetadataRoute } from "next";
import { PWA_ICONS } from "@/lib/pwa-icons";

/** Install CafeSync on a counter tablet: it opens on the dashboard. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CafeSync",
    short_name: "CafeSync",
    description: "QR ordering, kitchen display and billing for cafés.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#fbf5ea",
    theme_color: "#9b1b30",
    icons: PWA_ICONS,
  };
}
