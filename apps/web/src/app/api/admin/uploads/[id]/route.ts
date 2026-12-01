import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest, isUuid, notFound } from "@/lib/http";
import {
  buildSearchText,
  coursePrefixOf,
  normalizeCourseCode,
  paperColumns,
  toPaper,
} from "@/lib/papers";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  action: z.enum(["approve", "reject"]),
  /** Shown to the student when rejecting, e.g. "Photos are too blurry to read". */
  note: z.string().trim().max(500).optional().nullable(),
  /** Fix the details while approving, so search finds it correctly. */
  edits: z
    .object({
      courseCode: z.string().trim().min(2).max(30),
      courseName: z.string().trim().min(1).max(200),
      year: z.coerce.number().int().min(1950).max(2100),
      month: z.string().trim().min(1).max(20).nullable(),
      kind: z.enum(["exam", "cat", "other"]),
    })
    .partial()
    .optional(),
});

/** Approve (optionally correcting details) or reject an upload. */
export async function PATCH(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.response;

  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound("Upload not found");

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error);
  const { action, note, edits } = parsed.data;

  const [current] = await db
    .select({
      courseCode: papers.courseCode,
      courseName: papers.courseName,
      year: papers.year,
      month: papers.month,
      kind: papers.kind,
    })
    .from(papers)
    .where(eq(papers.id, id))
    .limit(1);
  if (!current) return notFound("Upload not found");

  // Merge edits over the stored details and rebuild everything search depends on.
  const courseCode = edits?.courseCode ? normalizeCourseCode(edits.courseCode) : current.courseCode;
  const courseName = edits?.courseName ?? current.courseName;
  const year = edits?.year ?? current.year;
  const month = edits && "month" in edits ? (edits.month ?? null) : current.month;
  const kind = edits?.kind ?? current.kind;
  const sitting = year ? (month ? `${month} ${year}` : `${year}`) : null;

  const [row] = await db
    .update(papers)
    .set({
      status: action === "approve" ? "approved" : "rejected",
      reviewedBy: g.session.user.id,
      reviewedAt: new Date(),
      reviewNote: action === "reject" ? (note ?? null) : null,
      ...(edits
        ? {
            title: courseCode ? `${courseCode} - ${courseName}` : courseName,
            courseCode,
            coursePrefix: courseCode ? coursePrefixOf(courseCode) : null,
            courseName,
            year,
            month,
            sitting,
            kind,
            searchText: buildSearchText({ courseCode, courseName, sitting, kind }),
          }
        : {}),
    })
    .where(eq(papers.id, id))
    .returning({ ...paperColumns, status: papers.status, reviewNote: papers.reviewNote });

  return NextResponse.json({
    upload: { ...toPaper(row), status: row.status, reviewNote: row.reviewNote },
  });
}
