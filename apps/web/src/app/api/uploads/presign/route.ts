import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest } from "@/lib/http";
import { getUploadUrl } from "@/lib/r2";
import { requireRole } from "@/lib/session";

export const dynamic = "force-dynamic";

const ALLOWED: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    ".docx",
};

const bodySchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z
    .string()
    .trim()
    .refine((t) => t in ALLOWED, { message: "Unsupported content type" }),
});

function extensionFor(fileName: string, contentType: string): string {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]{1,5})$/);
  return m ? `.${m[1]}` : ALLOWED[contentType];
}

export async function POST(req: Request) {
  const g = await requireRole(req, ["uploader", "admin"]);
  if (!g.ok) return g.response;

  const body = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  const { fileName, contentType } = parsed.data;

  const key = `uploads/${randomUUID()}${extensionFor(fileName, contentType)}`;
  const url = await getUploadUrl(key, contentType);
  return NextResponse.json({ url, key });
}
