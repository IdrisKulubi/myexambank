import { randomUUID } from "crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { papers, type PaperStatus } from "@/db/schema";
import { db } from "@/lib/db";
import { badRequest, jsonError } from "@/lib/http";
import {
  buildSearchText,
  coursePrefixOf,
  normalizeCourseCode,
  paperColumns,
  toPaper,
} from "@/lib/papers";
import { deleteObject, getObjectBytes, headObject, putObject } from "@/lib/r2";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";
// Joining many page photos into a PDF can take a few seconds.
export const maxDuration = 60;

const MB = 1024 * 1024;
const MAX_FILE_BYTES = 30 * MB; // a PDF or Word file
const MAX_PAGE_BYTES = 15 * MB; // one photo
const MAX_PAGES = 30;
const DAILY_LIMIT = 30; // uploads per student per 24h, against spam

const fileKey = z.string().regex(/^uploads\/[0-9a-f-]{36}\.(pdf|docx?)$/i, "Invalid file");
const pageKey = z.string().regex(/^uploads\/[0-9a-f-]{36}\.(jpg|png)$/i, "Invalid photo");

const details = {
  courseCode: z.string().trim().min(2, "Enter the course code").max(30),
  courseName: z.string().trim().min(1, "Enter the exam or CAT name").max(200),
  year: z.coerce.number().int().min(1950).max(new Date().getFullYear() + 1),
  month: z.string().trim().min(1).max(20).optional().nullable(),
  kind: z.enum(["exam", "cat", "other"]),
};

/** Either one PDF / Word file, or 1–30 page photos in reading order. */
const bodySchema = z.union([
  z.object({ key: fileKey, fileName: z.string().trim().min(1).max(255), ...details }),
  z.object({ pages: z.array(pageKey).min(1).max(MAX_PAGES), ...details }),
]);

/** Joins page photos (already in R2) into one A4-width PDF, one photo per page. */
async function photosToPdf(keys: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (const key of keys) {
    const head = await headObject(key);
    if (!head) throw new UploadError("A photo didn't finish uploading. Please try again.");
    if (head.sizeBytes > MAX_PAGE_BYTES) throw new UploadError("One of the photos is too large (max 15 MB).");
    const bytes = await getObjectBytes(key);
    const image = key.toLowerCase().endsWith(".png") ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    const width = 595; // A4 width in points; height follows the photo
    const height = (image.height / image.width) * width;
    pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  }
  return pdf.save();
}

class UploadError extends Error {}

export async function POST(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;
  const me = g.session.user;

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  const input = parsed.data;

  // Trusted roles publish straight away; everyone else waits for review.
  const trusted = me.role === "admin" || me.role === "uploader";
  const status: PaperStatus = trusted ? "approved" : "pending";

  if (!trusted) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(papers)
      .where(and(eq(papers.uploadedBy, me.id), gt(papers.createdAt, sql`now() - interval '1 day'`)));
    if (count >= DAILY_LIMIT) {
      return jsonError(429, "You've uploaded a lot today. Please try again tomorrow.");
    }
  }

  const courseCode = normalizeCourseCode(input.courseCode);
  const month = input.month ?? null;
  const sitting = month ? `${month} ${input.year}` : `${input.year}`;

  let r2Key: string;
  let fileName: string;
  let sizeBytes: number;
  try {
    if ("pages" in input) {
      const pdfBytes = await photosToPdf(input.pages);
      r2Key = `uploads/${randomUUID()}.pdf`;
      await putObject(r2Key, pdfBytes, "application/pdf");
      await Promise.all(input.pages.map(deleteObject));
      fileName = `${courseCode} ${sitting}.pdf`;
      sizeBytes = pdfBytes.byteLength;
    } else {
      const head = await headObject(input.key);
      if (!head) return badRequest("The file didn't finish uploading. Please try again.");
      if (head.sizeBytes > MAX_FILE_BYTES) {
        await deleteObject(input.key);
        return badRequest("That file is too large (max 30 MB).");
      }
      r2Key = input.key;
      fileName = input.fileName;
      sizeBytes = head.sizeBytes;
    }
  } catch (err) {
    if (err instanceof UploadError) return badRequest(err.message);
    // pdf-lib throws on corrupt or mislabelled images.
    return badRequest("We couldn't read one of the photos. Try taking it again.");
  }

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
      r2Key,
      fileName,
      sizeBytes,
      source: "upload",
      uploadedBy: me.id,
      status,
      ...(trusted ? { reviewedBy: me.id, reviewedAt: new Date() } : {}),
      searchText: buildSearchText({
        courseCode,
        courseName: input.courseName,
        sitting,
        kind: input.kind,
      }),
    })
    .onConflictDoNothing({ target: papers.r2Key })
    .returning(paperColumns);

  if (!row) return jsonError(409, "This file has already been uploaded");
  return NextResponse.json(
    { paper: toPaper(row), status, reviewNote: null },
    { status: 201 },
  );
}
