import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest } from "@/lib/http";
import { getUploadUrl } from "@/lib/r2";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** PDF, Word, or page photos (photos are joined into one PDF by POST /api/uploads). */
const ALLOWED: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    ".docx",
};

const bodySchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z
    .string()
    .trim()
    .refine((t) => t in ALLOWED, { message: "Upload a PDF, a Word document, or photos (JPEG or PNG)" }),
});

/** Any signed-in student may upload; what they upload waits for review before it's public. */
export async function POST(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  const { contentType } = parsed.data;

  // The extension always follows the declared type, so the key can't claim to be something else.
  const key = `uploads/${randomUUID()}${ALLOWED[contentType]}`;
  const url = await getUploadUrl(key, contentType);
  return NextResponse.json({ url, key });
}
