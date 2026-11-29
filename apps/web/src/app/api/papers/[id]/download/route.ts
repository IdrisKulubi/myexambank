import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { isUuid, notFound } from "@/lib/http";
import { DOWNLOAD_URL_TTL, getDownloadUrl } from "@/lib/r2";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound("Paper not found");

  const [row] = await db
    .select({ r2Key: papers.r2Key, fileName: papers.fileName })
    .from(papers)
    .where(eq(papers.id, id))
    .limit(1);
  if (!row) return notFound("Paper not found");

  const url = await getDownloadUrl(row.r2Key, { fileName: row.fileName });
  return NextResponse.json({ url, expiresIn: DOWNLOAD_URL_TTL });
}
