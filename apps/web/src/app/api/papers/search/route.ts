import { and, asc, count, desc, eq, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { papers } from "@/db/schema";
import { cached } from "@/lib/cache";
import { db } from "@/lib/db";
import { badRequest, cachedJson } from "@/lib/http";
import { isPublished, normalizeCourseCode, paperColumns, toPaper } from "@/lib/papers";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  // Optional: filters alone ("BBIT CATs from 2024") are a valid search.
  q: z.string().trim().max(200).default(""),
  prefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{1,10}$/)
    .transform((s) => s.toUpperCase())
    .optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  kind: z.enum(["exam", "cat", "other"]).optional(),
  /**
   * Result order. Left out: best match when there's a query, newest otherwise.
   * newest/oldest = year the paper was sat; added = newest uploads; az = course code.
   */
  sort: z.enum(["newest", "oldest", "added", "az"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(50),
  /** "1" also returns counts per type, year and programme for the filter chips. */
  facets: z.enum(["0", "1"]).optional(),
});

export type FacetCount<T> = { value: T; count: number };
export type SearchFacets = {
  kind: FacetCount<"exam" | "cat" | "other">[];
  year: FacetCount<number>[];
  prefix: FacetCount<string>[];
};

const MAX_PREFIX_FACETS = 300; // every subject, so the app's subject picker is complete
const MAX_YEAR_FACETS = 30;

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

/**
 * Public (see /api/papers).
 * GET /api/papers/search?q=&kind=&year=&prefix=&sort=&facets=1
 * With no q and no filters it returns the newest papers (and facets for the whole library).
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const parsed = querySchema.safeParse({
    q: sp.get("q") ?? undefined,
    prefix: sp.get("prefix") || undefined,
    year: sp.get("year") || undefined,
    kind: sp.get("kind") || undefined,
    sort: sp.get("sort") || undefined,
    limit: sp.get("limit") || undefined,
    facets: sp.get("facets") || undefined,
  });
  if (!parsed.success) return badRequest(parsed.error);
  const params = parsed.data;
  const { q, prefix, year, kind, sort, limit, facets } = params;

  // Same query => same answer for everyone, so keep it briefly (Redis) and let
  // the CDN keep it too. The no-filter facet counts are the hottest and slowest.
  const unfiltered = !q && !prefix && year === undefined && !kind;
  const key = `search:${JSON.stringify([q, prefix ?? null, year ?? null, kind ?? null, sort ?? null, limit, facets ?? "0"])}`;
  const body = await cached(key, unfiltered ? 300 : 60, () => runSearch(params));
  return cachedJson(body, unfiltered ? 300 : 60);
}

type SearchParams = z.infer<typeof querySchema>;

function orderFor(sort: SearchParams["sort"], score: SQL<number> | undefined): SQL[] {
  const newestYear = sql`${papers.year} desc nulls last`;
  const relevance = score ? [desc(score)] : [];
  switch (sort) {
    case "oldest":
      return [sql`${papers.year} asc nulls last`, ...relevance, desc(papers.createdAt)];
    case "added":
      return [desc(papers.createdAt), ...relevance];
    case "az":
      return [sql`${papers.courseCode} asc nulls last`, newestYear, ...relevance];
    case "newest":
      return [newestYear, ...relevance, desc(papers.createdAt)];
    default:
      // Best match first when searching; newest otherwise.
      return [...relevance, newestYear, desc(papers.createdAt)];
  }
}

async function runSearch({ q, prefix, year, kind, sort, limit, facets }: SearchParams) {
  let match: SQL | undefined;
  let score: SQL<number> | undefined;
  if (q) {
    const fullQ = sql`websearch_to_tsquery('simple', ${q})`;
    const pq = prefixTsQuery(q);
    const prefixQ = pq ? sql`to_tsquery('simple', ${pq})` : null;
    const codeGuess = normalizeCourseCode(q);

    // Match on: full-text (websearch syntax), prefix full-text (partial codes such
    // as "BEE31"), or trigram similarity (typos such as "electromagnetc"). The
    // `%` / `<%` operators are served by the gin_trgm_ops index on search_text.
    match = or(
      sql`${papers.search} @@ ${fullQ}`,
      prefixQ ? sql`${papers.search} @@ ${prefixQ}` : undefined,
      sql`${papers.searchText} % ${q}`,
      sql`${q} <% ${papers.searchText}`,
    );

    const prefixRank = prefixQ ? sql`ts_rank(${papers.search}, ${prefixQ}) * 2` : sql`0`;
    score = sql<number>`(
      ts_rank(${papers.search}, ${fullQ}) * 4
      + ${prefixRank}
      + word_similarity(${q}, ${papers.searchText})
      + similarity(${papers.searchText}, ${q}) * 0.5
      + (case when ${papers.courseCode} = ${codeGuess} then 2 else 0 end)
    )`;
  }

  const byPrefix = prefix ? eq(papers.coursePrefix, prefix) : undefined;
  const byYear = year !== undefined ? eq(papers.year, year) : undefined;
  const byKind = kind ? eq(papers.kind, kind) : undefined;
  const where = (...extra: (SQL | undefined)[]) => and(isPublished, match, ...extra);

  const rowsQuery = db
    .select(paperColumns)
    .from(papers)
    .where(where(byPrefix, byYear, byKind))
    .orderBy(...orderFor(sort, score), asc(papers.id))
    .limit(limit);

  if (facets !== "1") {
    const rows = await rowsQuery;
    return { papers: rows.map(toPaper) };
  }

  // Each facet is counted with the *other* filters applied, so a chip shows how
  // many papers you'd get by switching to it, not just the ones already showing.
  const n = count();
  const [rows, kindRows, yearRows, prefixRows] = await Promise.all([
    rowsQuery,
    db
      .select({ value: papers.kind, count: n })
      .from(papers)
      .where(where(byPrefix, byYear))
      .groupBy(papers.kind),
    db
      .select({ value: papers.year, count: n })
      .from(papers)
      .where(where(byPrefix, byKind, isNotNull(papers.year)))
      .groupBy(papers.year)
      .orderBy(desc(papers.year))
      .limit(MAX_YEAR_FACETS),
    db
      .select({ value: papers.coursePrefix, count: n })
      .from(papers)
      .where(where(byYear, byKind, isNotNull(papers.coursePrefix)))
      .groupBy(papers.coursePrefix)
      .orderBy(desc(n), asc(papers.coursePrefix))
      .limit(MAX_PREFIX_FACETS),
  ]);

  const kindOrder = ["exam", "cat", "other"] as const;
  const result: SearchFacets = {
    kind: kindOrder
      .map((k) => ({ value: k, count: Number(kindRows.find((r) => r.value === k)?.count ?? 0) }))
      .filter((f) => f.count > 0),
    year: yearRows.map((r) => ({ value: r.value as number, count: Number(r.count) })),
    prefix: prefixRows.map((r) => ({ value: r.value as string, count: Number(r.count) })),
  };

  return { papers: rows.map(toPaper), facets: result };
}
