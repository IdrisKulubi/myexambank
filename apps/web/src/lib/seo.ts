import type { Metadata } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "./site";

/** The root share card (src/app/opengraph-image.tsx). Pages that set openGraph lose it unless listed again. */
const SHARE_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "MyExamHub: every Strathmore past paper, searchable",
};

/**
 * Per-page metadata with a canonical URL and matching Open Graph / X tags.
 * Next merges metadata shallowly, so `openGraph` set here replaces the root one:
 * this helper always fills it in full.
 *
 * `title` is the page part only; the root layout's template adds " | MyExamHub".
 * Pass `absoluteTitle` to skip the template (the home page).
 */
export function pageMetadata({
  title,
  absoluteTitle,
  description = SITE_DESCRIPTION,
  path,
  noindex = false,
  type = "website",
}: {
  title?: string;
  absoluteTitle?: string;
  description?: string;
  path: string;
  noindex?: boolean;
  type?: "website" | "article";
}): Metadata {
  const fullTitle = absoluteTitle ?? (title ? `${title} | ${SITE_NAME}` : SITE_NAME);
  return {
    title: absoluteTitle ? { absolute: absoluteTitle } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type, siteName: SITE_NAME, locale: "en_KE", url: path, title: fullTitle, description, images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [SHARE_IMAGE] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
