import { NextResponse } from "next/server";
import { z } from "zod";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest, jsonError } from "@/lib/http";
import {
  buildSearchText,
  coursePrefixOf,
  normalizeCourseCode,
  paperColumns,
  toPaper,
} from "@/lib/papers";
import { headObject } from "@/lib/r2";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  key: z
    .string()
    .regex(/^uploads\/[0-9a-f-]{36}\.[a-z0-9]{1,5}$/i, "Invalid upload key"),
  fileName: z.string().trim().min(1).max(255),
  courseCode: z.string().trim().min(2).max(30),
  courseName: z.string().trim().min(1).max(200),
  year: z.coerce.number().int().min(1950).max(2100),
  month: z.string().trim().min(1).max(20).optional().nullable(),
  kind: z.enum(["exam", "cat", "other"]),
});

export async function POST(req: Request) {
  const g = await requireRole(req, ["uploader", "admin"]);
  if (!g.ok) return g.response;

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  const input = parsed.data;

  const head = await headObject(input.key);
  if (!head) return badRequest("Uploaded file not found in storage");

  const courseCode = normalizeCourseCode(input.courseCode);
  const month = input.month ?? null;
  const sitting = month ? `${month} ${input.year}` : `${input.year}`;

  const [row] = await db
    .insert(papers)
    .values({
      title: `${courseCode} - ${input.courseName}`,
      courseCode,
      coursePrefix: coursePrefixOf(courseCode),
      courseName: input.courseName,
      year: input.year,
      month,
      sitting,
      kind: input.kind,
      r2Key: input.key,
      fileName: input.fileName,
      sizeBytes: head.sizeBytes,
      source: "upload",
      uploadedBy: g.session.user.id,
      searchText: buildSearchText({
        courseCode,
        courseName: input.courseName,
        sitting,
        kind: input.kind,
      }),
    })
    .onConflictDoNothing({ target: papers.r2Key })
    .returning(paperColumns);

  if (!row) return jsonError(409, "This file has already been registered");
  return NextResponse.json({ paper: toPaper(row) }, { status: 201 });
}
