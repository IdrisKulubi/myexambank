import { NextResponse } from "next/server";
import { z } from "zod";
import { PROBLEM_CATEGORIES, problemReports } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest } from "@/lib/http";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  category: z.enum(PROBLEM_CATEGORIES),
  message: z.string().trim().min(1, "Describe the problem").max(2000),
  paperRef: z.string().trim().max(200).optional().nullable(),
  paperId: z.string().uuid().optional().nullable(),
  appVersion: z.string().trim().max(40).optional().nullable(),
  platform: z.string().trim().max(40).optional().nullable(),
});

/** Saves a problem report from the signed-in user (Me → Report a Problem). */
export async function POST(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  const input = parsed.data;

  const [row] = await db
    .insert(problemReports)
    .values({
      userId: g.session.user.id,
      category: input.category,
      message: input.message,
      paperRef: input.paperRef || null,
      paperId: input.paperId ?? null,
      appVersion: input.appVersion ?? null,
      platform: input.platform ?? null,
    })
    .returning({ id: problemReports.id, createdAt: problemReports.createdAt });

  return NextResponse.json({ report: row }, { status: 201 });
}
