import { and, asc, desc, eq, or, sql, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest } from "@/lib/http";
import { normalizeCourseCode, paperColumns, toPaper } from "@/lib/papers";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  q: z.string().trim().min(1).max(200),
  prefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{1,10}$/)
    .transform((s) => s.toUpperCase())
    .optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  kind: z.enum(["exam", "cat", "other"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(50),
});

/**
 * "bee31 electro" -> "bee31:* & electro:*". Only letter/digit tokens are kept,
 * so the result is always valid `to_tsquery` syntax.
 */
function prefixTsQuery(q: string): string | null {
  const tokens = q.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!tokens?.length) return null;
  return tokens
    .slice(0, 8)
    .map((t) => `${t}:*`)
    .join(" & ");
}

export async function GET(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const sp = new URL(req.url).searchParams;
  const parsed = querySchema.safeParse({
    q: sp.get("q") ?? "",
    prefix: sp.get("prefix") || undefined,
    year: sp.get("year") || undefined,
    kind: sp.get("kind") || undefined,
    limit: sp.get("limit") || undefined,
  });
  if (!parsed.success) return badRequest(parsed.error);
  const { q, prefix, year, kind, limit } = parsed.data;

  const fullQ = sql`websearch_to_tsquery('simple', ${q})`;
  const pq = prefixTsQuery(q);
  const prefixQ = pq ? sql`to_tsquery('simple', ${pq})` : null;
  const codeGuess = normalizeCourseCode(q);

  // Match on: full-text (websearch syntax), prefix full-text (partial codes such
  // as "BEE31"), or trigram similarity (typos such as "electromagnetc"). The
  // `%` / `<%` operators are served by the gin_trgm_ops index on search_text.
  const match = or(
    sql`${papers.search} @@ ${fullQ}`,
    prefixQ ? sql`${papers.search} @@ ${prefixQ}` : undefined,
    sql`${papers.searchText} % ${q}`,
    sql`${q} <% ${papers.searchText}`,
  );

  const prefixRank = prefixQ
    ? sql`ts_rank(${papers.search}, ${prefixQ}) * 2`
    : sql`0`;

  const score = sql<number>`(
    ts_rank(${papers.search}, ${fullQ}) * 4
    + ${prefixRank}
    + word_similarity(${q}, ${papers.searchText})
    + similarity(${papers.searchText}, ${q}) * 0.5
    + (case when ${papers.courseCode} = ${codeGuess} then 2 else 0 end)
  )`;

  const filters: (SQL | undefined)[] = [match];
  if (prefix) filters.push(eq(papers.coursePrefix, prefix));
  if (year !== undefined) filters.push(eq(papers.year, year));
  if (kind) filters.push(eq(papers.kind, kind));

  const rows = await db
    .select({ ...paperColumns, score })
    .from(papers)
    .where(and(...filters))
    .orderBy(desc(score), sql`${papers.year} desc nulls last`, asc(papers.id))
    .limit(limit);

  return NextResponse.json({ papers: rows.map(toPaper) });
}
