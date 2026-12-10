import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { surveyResponses } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest, notFound } from "@/lib/http";
import { requireSession } from "@/lib/session";
import { isSurveyKey, opportunitiesBodySchema } from "@/lib/surveys";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string }> };

/** Whether the signed-in student still has to see this survey. */
export async function GET(req: Request, ctx: Ctx) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;
  const { key } = await ctx.params;
  if (!isSurveyKey(key)) return notFound("Survey not found");

  const [row] = await db
    .select({ id: surveyResponses.id })
    .from(surveyResponses)
    .where(and(eq(surveyResponses.surveyKey, key), eq(surveyResponses.userId, g.session.user.id)))
    .limit(1);

  return NextResponse.json({ due: !row });
}

/**
 * Saves the student's answer or skip. The first one wins: a retry from the app
 * (or a second device) is accepted without changing what was stored.
 */
export async function POST(req: Request, ctx: Ctx) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;
  const { key } = await ctx.params;
  if (!isSurveyKey(key)) return notFound("Survey not found");

  const parsed = opportunitiesBodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error);
  const b = parsed.data;
  const completed = b.status === "completed";

  await db
    .insert(surveyResponses)
    .values({
      surveyKey: key,
      userId: g.session.user.id,
      status: b.status,
      skippedAtStep: completed ? null : (b.skippedAtStep ?? null),
      interested: b.interested ?? null,
      answers: b.answers,
      comment: b.comment || null,
      platform: b.platform ?? null,
      appVersion: b.appVersion ?? null,
      durationMs: b.durationMs ?? null,
    })
    .onConflictDoNothing({ target: [surveyResponses.surveyKey, surveyResponses.userId] });

  return NextResponse.json({ saved: true }, { status: 201 });
}
