import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { surveyResponses } from "@/db/schema";
import { db } from "@/lib/db";
import { notFound } from "@/lib/http";
import { requireRole } from "@/lib/session";
import { isSurveyKey, SURVEYS } from "@/lib/surveys";

export const dynamic = "force-dynamic";

const MAX_ROWS = 20_000;

type Counts = Record<string, number>;

function tally(target: Counts, values: readonly string[] | undefined) {
  for (const v of values ?? []) target[v] = (target[v] ?? 0) + 1;
}

/** Admin: totals, answer breakdowns and the latest comments for one survey. */
export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.response;
  const { key } = await ctx.params;
  if (!isSurveyKey(key)) return notFound("Survey not found");

  const rows = await db
    .select()
    .from(surveyResponses)
    .where(eq(surveyResponses.surveyKey, key))
    .orderBy(desc(surveyResponses.createdAt))
    .limit(MAX_ROWS);

  const kinds: Counts = {};
  const notify: Counts = {};
  const reasons: Counts = {};
  const skippedAt: Counts = {};
  const platforms: Counts = {};
  let completed = 0;
  let yes = 0;
  let no = 0;
  let durationSum = 0;
  let durationN = 0;

  for (const r of rows) {
    tally(platforms, [r.platform ?? "unknown"]);
    if (r.interested === true) yes++;
    if (r.interested === false) no++;
    if (r.status === "completed") {
      completed++;
      if (r.durationMs != null) {
        durationSum += r.durationMs;
        durationN++;
      }
    } else {
      tally(skippedAt, [r.skippedAtStep ?? "unknown"]);
    }
    tally(kinds, r.answers.kinds);
    tally(reasons, r.answers.reasons);
    if (r.answers.notify) tally(notify, [r.answers.notify]);
  }

  const comments = rows
    .filter((r) => r.comment)
    .slice(0, 200)
    .map((r) => ({
      id: r.id,
      comment: r.comment as string,
      interested: r.interested,
      platform: r.platform,
      createdAt: r.createdAt.toISOString(),
    }));

  const survey = SURVEYS[key];
  return NextResponse.json({
    survey: {
      key: survey.key,
      title: survey.title,
      question: survey.question,
      labels: { kinds: survey.kinds, notify: survey.notify, reasons: survey.reasons },
    },
    summary: {
      total: rows.length,
      completed,
      skipped: rows.length - completed,
      yes,
      no,
      avgDurationMs: durationN ? Math.round(durationSum / durationN) : null,
      truncated: rows.length === MAX_ROWS,
    },
    kinds,
    notify,
    reasons,
    skippedAt,
    platforms,
    comments,
  });
}
