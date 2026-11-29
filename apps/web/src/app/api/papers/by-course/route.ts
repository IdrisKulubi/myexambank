import { asc, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest } from "@/lib/http";
import { normalizeCourseCode, paperColumns, toPaper } from "@/lib/papers";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  code: z.string().trim().min(2).max(30),
});

export async function GET(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const parsed = querySchema.safeParse({
    code: new URL(req.url).searchParams.get("code") ?? "",
  });
  if (!parsed.success) return badRequest(parsed.error);
  const code = normalizeCourseCode(parsed.data.code);

  const rows = await db
    .select(paperColumns)
    .from(papers)
    .where(eq(papers.courseCode, code))
    .orderBy(
      sql`${papers.year} desc nulls last`,
      desc(papers.createdAt),
      asc(papers.id),
    )
    .limit(100);

  return NextResponse.json({ papers: rows.map(toPaper) });
}
