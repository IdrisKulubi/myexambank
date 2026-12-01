import { NextResponse } from "next/server";
import { isReviewerLoginEnabled } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** Public, tiny: which optional sign-in options the apps should show right now. */
export async function GET() {
  const reviewerLogin = await isReviewerLoginEnabled();
  return NextResponse.json({ reviewerLogin }, { headers: { "Cache-Control": "no-store" } });
}
