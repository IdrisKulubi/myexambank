import { eq } from "drizzle-orm";
import { papers } from "@/db/schema";
import { db } from "@/lib/db";
import { isUuid, notFound } from "@/lib/http";
import { canSeePaper } from "@/lib/papers";
import { getObjectStream } from "@/lib/r2";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Bytes of a paper for the web's in-page viewer. Unlike `/download`, no
 * shareable URL is handed out: the PDF is drawn onto canvases client-side, so
 * the browser's own viewer (with its save/print buttons) never opens. Saving a
 * copy is an app feature. POST so the route can't be opened as a plain link.
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const g = await requireSession(req);
  if (!g.ok) return g.response;

  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound("Paper not found");

  const [row] = await db
    .select({ r2Key: papers.r2Key, status: papers.status, uploadedBy: papers.uploadedBy })
    .from(papers)
    .where(eq(papers.id, id))
    .limit(1);
  const viewer = { id: g.session.user.id, role: g.session.user.role };
  if (!row || !canSeePaper(row, viewer)) return notFound("Paper not found");

  const { body, size } = await getObjectStream(row.r2Key);
  return new Response(body, {
    headers: {
      // Not application/pdf, so the browser never offers to open or save it.
      "Content-Type": "application/octet-stream",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(size != null ? { "Content-Length": String(size) } : {}),
    },
  });
}
