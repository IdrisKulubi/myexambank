import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { paperColumns, toPaper, type MyUpload } from "@/lib/papers";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The signed-in student's uploads, newest first, with review status (pending / approved / rejected). */
export async function GET(req: Request) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const rows = await db
    .select({ ...paperColumns, status: papers.status, reviewNote: papers.reviewNote })
    .from(papers)
    .where(eq(papers.uploadedBy, g.session.user.id))
    .orderBy(desc(papers.createdAt))
    .limit(200);

  const uploads: MyUpload[] = rows.map((r) => ({
    ...toPaper(r),
    status: r.status,
    reviewNote: r.status === "rejected" ? r.reviewNote : null,
  }));
  return NextResponse.json({ uploads });
}
