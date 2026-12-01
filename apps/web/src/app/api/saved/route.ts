import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { papers, savedPapers } from "@/db/schema";
import { db } from "@/lib/db";
import { paperColumns, toPaper } from "@/lib/papers";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const MAX_SAVED = 500;

/** The signed-in student's saved papers, most recently saved first. */
export async function GET(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const rows = await db
    .select(paperColumns)
    .from(savedPapers)
    .innerJoin(papers, eq(papers.id, savedPapers.paperId))
    .where(eq(savedPapers.userId, g.session.user.id))
    .orderBy(desc(savedPapers.createdAt))
    .limit(MAX_SAVED);

  return NextResponse.json({ papers: rows.map(toPaper) });
}
