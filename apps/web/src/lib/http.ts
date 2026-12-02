import { NextResponse } from "next/server";
import type { ZodError } from "zod";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, ...extra }, { status });
}

export const unauthorized = () => jsonError(401, "Unauthorized");
export const forbidden = () => jsonError(403, "Forbidden");
export const notFound = (what = "Not found") => jsonError(404, what);

/**
 * JSON response the Vercel CDN may keep for `sMaxAge` seconds and serve stale
 * for a further `staleWhileRevalidate` while it refreshes. Browsers always
 * revalidate (`max-age=0`). Only for public, non-personalised data.
 */
export function cachedJson(body: unknown, sMaxAge = 60, staleWhileRevalidate = 600) {
  return NextResponse.json(body, {
    headers: {
      "Cache-Control": `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${staleWhileRevalidate}`,
    },
  });
}

export function badRequest(err: ZodError | string) {
  if (typeof err === "string") return jsonError(400, err);
  return jsonError(400, "Invalid request", {
    issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  });
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: string): boolean {
  return UUID_RE.test(v);
}
