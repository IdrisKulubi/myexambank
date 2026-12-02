import { and, asc, eq, gt, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { papers } from "@/db/schema";
import { cached } from "@/lib/cache";
import { db } from "@/lib/db";
import { badRequest, cachedJson, isUuid } from "@/lib/http";
import { decodeCursor, encodeCursor, isPublished, paperColumns, toPaper } from "@/lib/papers";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

/** Public: paper metadata is not personal, and open listing lets search engines and shared links work. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const parsed = querySchema.safeParse({
    cursor: sp.get("cursor") || undefined,
    limit: sp.get("limit") || undefined,
  });
  if (!parsed.success) return badRequest(parsed.error);
  const { cursor: rawCursor, limit } = parsed.data;

  let where: SQL | undefined;
  if (rawCursor) {
    const c = decodeCursor(rawCursor);
    if (!c || !isUuid(c.id)) return badRequest("Invalid cursor");
    // Order is (year DESC NULLS LAST, id ASC); fetch rows strictly after the cursor.
    where =
      c.y === null
        ? and(isNull(papers.year), gt(papers.id, c.id))
        : or(
            lt(papers.year, c.y),
            and(eq(papers.year, c.y), gt(papers.id, c.id)),
            isNull(papers.year),
          );
  }

  const body = await cached(`list:${rawCursor ?? ""}:${limit}`, 60, async () => {
    const rows = await db
      .select(paperColumns)
      .from(papers)
      .where(and(isPublished, where))
      .orderBy(sql`${papers.year} desc nulls last`, asc(papers.id))
      .limit(limit + 1);

    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const nextCursor =
      rows.length > limit && last ? encodeCursor({ y: last.year, id: last.id }) : null;

    return { papers: page.map(toPaper), nextCursor };
  });

  return cachedJson(body, 60);
}
