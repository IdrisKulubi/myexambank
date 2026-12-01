import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { papers, savedPapers } from "@/db/schema";
import { db } from "@/lib/db";
import { isUuid, notFound } from "@/lib/http";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ paperId: string }> };

/** Save a paper. Idempotent: saving twice is fine. */
export async function PUT(req: Request, ctx: Ctx) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const { paperId } = await ctx.params;
  if (!isUuid(paperId)) return notFound("Paper not found");

  const [exists] = await db.select({ id: papers.id }).from(papers).where(eq(papers.id, paperId)).limit(1);
  if (!exists) return notFound("Paper not found");

  await db
    .insert(savedPapers)
    .values({ userId: g.session.user.id, paperId })
    .onConflictDoNothing();

  return NextResponse.json({ saved: true });
}

/** Remove a paper from the student's saved list. Idempotent. */
export async function DELETE(req: Request, ctx: Ctx) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const { paperId } = await ctx.params;
  if (!isUuid(paperId)) return notFound("Paper not found");

  await db
    .delete(savedPapers)
    .where(and(eq(savedPapers.userId, g.session.user.id), eq(savedPapers.paperId, paperId)));

  return NextResponse.json({ saved: false });
}
