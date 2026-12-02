import type { MetadataRoute } from "next";
import { ANDROID_PACKAGE, ANDROID_APP_URL, IOS_APP_ID, IOS_APP_URL } from "@/lib/app-links";
import { BRAND_COLOR, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

/** /manifest.webmanifest: install metadata, and links the web app to the store apps. */
export default function manifest(): MetadataRoute.Manifest {
  const related: MetadataRoute.Manifest["related_applications"] = [];
  if (ANDROID_PACKAGE && ANDROID_APP_URL) related.push({ platform: "play", url: ANDROID_APP_URL, id: ANDROID_PACKAGE });
  if (IOS_APP_ID && IOS_APP_URL) related.push({ platform: "itunes", url: IOS_APP_URL, id: IOS_APP_ID });

  return {
    name: `${SITE_NAME} — Strathmore past papers`,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    id: "/",
    start_url: "/papers",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: BRAND_COLOR,
    categories: ["education", "productivity"],
    lang: "en",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    ...(related.length ? { related_applications: related, prefer_related_applications: false } : {}),
  };
}
