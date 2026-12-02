import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { papers } from "@/db/schema";
import { cached } from "@/lib/cache";
import { db } from "@/lib/db";
import { badRequest, cachedJson } from "@/lib/http";
import { isPublished, normalizeCourseCode, paperColumns, toPaper } from "@/lib/papers";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  code: z.string().trim().min(2).max(30),
});

/** Public (see /api/papers). */
export async function GET(req: Request) {
  const parsed = querySchema.safeParse({
    code: new URL(req.url).searchParams.get("code") ?? "",
  });
  if (!parsed.success) return badRequest(parsed.error);
  const code = normalizeCourseCode(parsed.data.code);

  const body = await cached(`by-course:${code}`, 120, async () => {
    const rows = await db
      .select(paperColumns)
      .from(papers)
      .where(and(isPublished, eq(papers.courseCode, code)))
      .orderBy(
        sql`${papers.year} desc nulls last`,
        desc(papers.createdAt),
        asc(papers.id),
      )
      .limit(100);
    return { papers: rows.map(toPaper) };
  });

  return cachedJson(body, 120);
}
