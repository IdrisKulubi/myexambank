/**
 * Browser origins allowed to call the API (CORS + Better Auth trustedOrigins).
 * Next.js App Router does not emit CORS headers from trustedOrigins alone, so the
 * auth route and `src/proxy.ts` apply them explicitly.
 */
function appUrlOrigin(): string[] {
  const out: string[] = [];
  for (const raw of [process.env.NEXT_PUBLIC_APP_URL, process.env.BETTER_AUTH_URL]) {
    if (!raw) continue;
    try {
      out.push(new URL(raw).origin);
    } catch {
      // ignore malformed env values
    }
  }
  return out;
}

export const WEB_CORS_ORIGINS: string[] = Array.from(
  new Set([
    ...appUrlOrigin(),
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
    // Expo web dev server
    "http://localhost:8081",
    "http://localhost:8082",
  ]),
);

export function isLocalDevHttpOrigin(origin: string): boolean {
  try {
    const u = new URL(origin);
    return (
      u.protocol === "http:" &&
      (u.hostname === "localhost" || u.hostname === "127.0.0.1")
    );
  } catch {
    return false;
  }
}

export function isCorsAllowedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (WEB_CORS_ORIGINS.includes(origin)) return true;
  return isLocalDevHttpOrigin(origin);
}

export const CORS_ALLOW_HEADERS =
  "Content-Type, Authorization, Cookie, Set-Cookie, X-Requested-With, Accept, Origin, Referer, User-Agent, sec-ch-ua, sec-ch-ua-mobile, sec-ch-ua-platform";

export const CORS_ALLOW_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";

/** Adds Access-Control-* headers for allowed origins (mutates `headers`). */
export function setCorsHeaders(headers: Headers, origin: string | null): void {
  if (origin && isCorsAllowedOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
  }
  headers.append("Vary", "Origin");
}

/** 204 preflight response with CORS headers. */
export function corsPreflight(origin: string | null): Response {
  const headers = new Headers();
  setCorsHeaders(headers, origin);
  headers.set("Access-Control-Allow-Methods", CORS_ALLOW_METHODS);
  headers.set("Access-Control-Allow-Headers", CORS_ALLOW_HEADERS);
  headers.set("Access-Control-Max-Age", "86400");
  return new Response(null, { status: 204, headers });
}
