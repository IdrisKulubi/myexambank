import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { corsPreflight, setCorsHeaders } from "@/lib/web-cors-origins";

/**
 * Optimistic gate only (cookie / Bearer presence). Route handlers do the real
 * session validation via `getSession` / `requireSession` in `@/lib/session`.
 */
// Paper listing, search and details are public; only the PDF download needs a session.
const PROTECTED_API = [/^\/api\/papers\/[^/]+\/download$/, /^\/api\/me(\/|$)/, /^\/api\/uploads(\/|$)/, /^\/api\/reports(\/|$)/, /^\/api\/saved(\/|$)/, /^\/api\/admin(\/|$)/];

function hasBearer(req: NextRequest): boolean {
  const h = req.headers.get("authorization");
  return !!h && h.startsWith("Bearer ") && h.length > "Bearer ".length;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const origin = req.headers.get("origin");

  // Better Auth handles its own CORS in the route handler.
  if (pathname.startsWith("/api/auth/") || pathname === "/api/auth") {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    if (req.method === "OPTIONS") return corsPreflight(origin);

    if (PROTECTED_API.some((r) => r.test(pathname))) {
      if (!getSessionCookie(req) && !hasBearer(req)) {
        const res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        setCorsHeaders(res.headers, origin);
        return res;
      }
    }

    const res = NextResponse.next();
    setCorsHeaders(res.headers, origin);
    return res;
  }

  return NextResponse.next();
}

export default proxy;

export const config = {
  matcher: ["/api/:path*"],
};
