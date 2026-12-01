import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest } from "@/lib/http";
import { requireRole } from "@/lib/session";
import { isReviewerLoginEnabled, setReviewerLoginEnabled } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.response;
  return NextResponse.json({ reviewerLogin: await isReviewerLoginEnabled() });
}

const bodySchema = z.object({ reviewerLogin: z.boolean() });

export async function PATCH(req: Request) {
  const g = await requireRole(req, ["admin"]);
  if (!g.ok) return g.response;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error);

  await setReviewerLoginEnabled(parsed.data.reviewerLogin, g.session.user.id);
  return NextResponse.json({ reviewerLogin: parsed.data.reviewerLogin });
}
