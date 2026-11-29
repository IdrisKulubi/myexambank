import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { session as sessionTable } from "@/db/schema";
import type { UserRole } from "@/db/schema";
import { forbidden, unauthorized } from "@/lib/http";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
};

export type AppSession = {
  session: {
    id: string;
    userId: string;
    token: string;
    expiresAt: Date;
    ipAddress?: string | null;
    userAgent?: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  user: SessionUser;
};

function normalizeRole(role: unknown): UserRole {
  return role === "admin" || role === "uploader" ? role : "user";
}

/** Extracts the raw session token from `Authorization: Bearer <token>[.<sig>]`. */
export function getBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim().split(".")[0];
  return token || null;
}

/**
 * Better Auth cookie session (web) first, then `Authorization: Bearer <session token>`
 * looked up in `session.token` (mobile). Returns null when unauthenticated.
 */
export async function getSession(req: Request): Promise<AppSession | null> {
  const cookieSession = await auth.api.getSession({ headers: req.headers });
  if (cookieSession) {
    const u = cookieSession.user as unknown as SessionUser & { image?: string | null };
    return {
      session: cookieSession.session as AppSession["session"],
      user: { ...u, image: u.image ?? null, role: normalizeRole(u.role) },
    };
  }

  const token = getBearerToken(req);
  if (!token) return null;

  const dbSession = await db.query.session.findFirst({
    where: eq(sessionTable.token, token),
    with: { user: true },
  });

  if (!dbSession || dbSession.expiresAt <= new Date()) return null;

  const { user, ...s } = dbSession;
  return {
    session: s,
    user: { ...user, role: normalizeRole(user.role) },
  };
}

type Guard =
  | { ok: true; session: AppSession }
  | { ok: false; response: Response };

/** `const g = await requireSession(req); if (!g.ok) return g.response;` */
export async function requireSession(req: Request): Promise<Guard> {
  const session = await getSession(req);
  if (!session) return { ok: false, response: unauthorized() };
  return { ok: true, session };
}

/** 401 when signed out, 403 when the user's role is not in `roles`. */
export async function requireRole(
  req: Request,
  roles: readonly UserRole[],
): Promise<Guard> {
  const g = await requireSession(req);
  if (!g.ok) return g;
  if (!roles.includes(g.session.user.role)) {
    return { ok: false, response: forbidden() };
  }
  return g;
}
