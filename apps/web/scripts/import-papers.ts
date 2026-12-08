/**
 * Imports data/papers.jsonl into the `papers` table (upsert on source_id).
 * Run: pnpm --filter web-app import:papers [file.jsonl]
 * Idempotent: re-running updates existing rows in place.
 */
import { createReadStream } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../src/db/schema";

dotenv.config({ path: path.resolve(__dirname, "../.env.local") });

const BATCH_SIZE = 500;
// Optional first argument: another JSONL file, e.g. only the rows from a top-up sync,
// so a partial import doesn't rewrite titles fixed by hand on existing rows.
const DATA_FILE = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : path.resolve(__dirname, "../../../data/papers.jsonl");

type Row = typeof schema.papers.$inferInsert;

type JsonLine = {
  title: string;
  courseName: string;
  kind: string;
  r2Key: string;
  fileName: string;
  sizeBytes: number;
  source: string;
  sourceId: string;
  searchText: string;
  coursePrefix?: string | null;
  courseCode?: string | null;
  year?: number | null;
  month?: string | null;
  sitting?: string | null;
  sourceUrl?: string | null;
};

function toRow(j: JsonLine, lineNo: number): Row {
  for (const k of ["title", "courseName", "r2Key", "fileName", "source", "sourceId", "searchText"] as const) {
    if (typeof j[k] !== "string" || !j[k]) {
      throw new Error(`line ${lineNo}: missing ${k}`);
    }
  }
  const kind = j.kind === "cat" || j.kind === "other" ? j.kind : "exam";
  const source = j.source === "upload" ? "upload" : "su_plus";
  return {
    title: j.title,
    courseName: j.courseName,
    kind,
    r2Key: j.r2Key,
    fileName: j.fileName,
    sizeBytes: Math.trunc(Number(j.sizeBytes) || 0),
    source,
    sourceId: j.sourceId,
    searchText: j.searchText,
    coursePrefix: j.coursePrefix ?? null,
    courseCode: j.courseCode ?? null,
    year: Number.isInteger(j.year) ? (j.year as number) : null,
    month: j.month ?? null,
    sitting: j.sitting ?? null,
    sourceUrl: j.sourceUrl ?? null,
  };
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set (apps/web/.env.local)");
    process.exit(1);
  }
  const db = drizzle(neon(url), { schema });
  const { papers } = schema;

  const flush = async (batch: Row[]) => {
    // De-dupe within a batch: ON CONFLICT cannot touch the same row twice.
    const unique = Array.from(new Map(batch.map((r) => [r.sourceId, r])).values());
    await db
      .insert(papers)
      .values(unique)
      .onConflictDoUpdate({
        target: papers.sourceId,
        set: {
          title: sql`excluded.title`,
          courseCode: sql`excluded.course_code`,
          coursePrefix: sql`excluded.course_prefix`,
          courseName: sql`excluded.course_name`,
          year: sql`excluded.year`,
          month: sql`excluded.month`,
          sitting: sql`excluded.sitting`,
          kind: sql`excluded.kind`,
          r2Key: sql`excluded.r2_key`,
          fileName: sql`excluded.file_name`,
          sizeBytes: sql`excluded.size_bytes`,
          source: sql`excluded.source`,
          sourceUrl: sql`excluded.source_url`,
          searchText: sql`excluded.search_text`,
        },
      });
    return unique.length;
  };

  const rl = createInterface({
    input: createReadStream(DATA_FILE, { encoding: "utf8" }),
    crlfDelay: Infinity,
  });

  let lineNo = 0;
  let written = 0;
  let batch: Row[] = [];
  const started = Date.now();

  for await (const line of rl) {
    lineNo++;
    const trimmed = line.trim();
    if (!trimmed) continue;
    batch.push(toRow(JSON.parse(trimmed) as JsonLine, lineNo));
    if (batch.length >= BATCH_SIZE) {
      written += await flush(batch);
      batch = [];
      console.log(`upserted ${written} rows...`);
    }
  }
  if (batch.length) written += await flush(batch);

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(papers);
  console.log(
    `done: ${written} rows upserted from ${lineNo} lines in ${((Date.now() - started) / 1000).toFixed(1)}s; papers table now has ${count} rows`,
  );
}

main().catch((err) => {
  // Drizzle wraps driver errors; the message embeds every bound param, so print
  // the underlying cause and only a short prefix of the query.
  const e = err as { message?: string; cause?: { message?: string; code?: string } };
  const head = (e?.message ?? String(err)).split("\n")[0].slice(0, 200);
  console.error(`import failed: ${head}`);
  if (e?.cause?.message) {
    console.error(`cause: ${e.cause.code ? `[${e.cause.code}] ` : ""}${e.cause.message}`);
  }
  process.exit(1);
});
