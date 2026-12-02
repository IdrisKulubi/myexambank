/**
 * Public contact details shown on the legal pages. Keep in sync with
 * apps/native/src/lib/links.ts.
 * TODO before App Store submission: replace with a real, monitored inbox.
 */
export const SUPPORT_EMAIL = "support@myexamhub.app";

/** Shown as "Last updated" on /privacy and /terms. */
export const LEGAL_LAST_UPDATED = "30 November 2026";

/**
 * Canonical public origin, no trailing slash. Used for canonical URLs, the sitemap,
 * robots.txt, Open Graph and structured data. Set NEXT_PUBLIC_APP_URL in each environment.
 */
export const SITE_URL = (() => {
  const raw = process.env.NEXT_PUBLIC_APP_URL || "https://www.myexamhub.app";
  try {
    return new URL(raw).origin;
  } catch {
    return "https://www.myexamhub.app";
  }
})();

export const SITE_NAME = "MyExamHub";

/** Default description: used on the home page, Open Graph and the web manifest. */
export const SITE_DESCRIPTION =
  "Every Strathmore University past paper, searchable. Find past exams and CATs by course code or name and open the PDF instantly. Free for students.";

/** Brand blue, matches --color-primary and the app icon. */
export const BRAND_COLOR = "#0D87E1";

/** Absolute URL for a path on this site. */
export function absoluteUrl(path = "/"): string {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
