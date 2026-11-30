import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { requireSession } from "@/lib/session";
import { db } from "@/lib/db";
import { account, user } from "@/db/schema";
import { revokeAppleToken } from "@/lib/apple";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;
  const u = g.session.user;
  return NextResponse.json({
    user: {
      id: u.id,
      name: u.name,
      email: u.email,
      image: u.image ?? null,
      role: u.role,
    },
  });
}

/**
 * Permanently deletes the signed-in user's account (App Store guideline 5.1.1(v)).
 * Sessions and linked sign-in accounts cascade; papers they uploaded stay in the
 * library with `uploaded_by` set to null.
 */
export async function DELETE(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;
  const userId = g.session.user.id;

  const appleAccounts = await db
    .select({ refreshToken: account.refreshToken, accessToken: account.accessToken })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "apple")));

  for (const a of appleAccounts) {
    if (a.refreshToken) await revokeAppleToken(a.refreshToken, "refresh_token");
    else if (a.accessToken) await revokeAppleToken(a.accessToken, "access_token");
  }

  await db.delete(user).where(eq(user.id, userId));

  return NextResponse.json({ deleted: true });
}
