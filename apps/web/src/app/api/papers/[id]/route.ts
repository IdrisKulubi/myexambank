import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { isUuid, notFound } from "@/lib/http";
import { canSeePaper, paperColumns, toPaper } from "@/lib/papers";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Public for approved papers (see /api/papers). A pending or rejected upload is
 * visible only to its uploader and admins; everyone else gets 404, so it can't be found.
 * The PDF itself stays behind sign-in: POST ./download.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound("Paper not found");

  const [row] = await db
    .select({ ...paperColumns, status: papers.status, uploadedBy: papers.uploadedBy })
    .from(papers)
    .where(eq(papers.id, id))
    .limit(1);
  if (!row) return notFound("Paper not found");

  if (row.status !== "approved") {
    const s = await getSession(req);
    if (!canSeePaper(row, s ? { id: s.user.id, role: s.user.role } : null)) {
      return notFound("Paper not found");
    }
  }

  return NextResponse.json({ paper: toPaper(row) });
}
