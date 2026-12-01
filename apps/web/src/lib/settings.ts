import { eq } from "drizzle-orm";
import { appSettings, session as sessionTable, user as userTable } from "@/db/schema";
import { db } from "@/lib/db";

export const REVIEWER_LOGIN_KEY = "reviewer_login_enabled";

/** The shared App Store / Play review account. Created on first use. */
export const REVIEWER_EMAIL = (process.env.REVIEWER_EMAIL || "reviewer@myexamhub.app").toLowerCase();
export const REVIEWER_NAME = "App Reviewer";

/** Off unless an admin has switched it on (a missing row means off). */
export async function isReviewerLoginEnabled(): Promise<boolean> {
  try {
    const row = await db.query.appSettings.findFirst({
      where: eq(appSettings.key, REVIEWER_LOGIN_KEY),
    });
    return row?.enabled ?? false;
  } catch {
    // Settings table missing / DB hiccup: fail closed so the button never leaks.
    return false;
  }
}

export async function setReviewerLoginEnabled(enabled: boolean, adminId: string) {
  await db
    .insert(appSettings)
    .values({ key: REVIEWER_LOGIN_KEY, enabled, updatedBy: adminId })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { enabled, updatedBy: adminId, updatedAt: new Date() },
    });

  if (!enabled) {
    // Closing the door also ends any review sessions that are still open.
    const reviewer = await db.query.user.findFirst({
      where: eq(userTable.email, REVIEWER_EMAIL),
      columns: { id: true },
    });
    if (reviewer) await db.delete(sessionTable).where(eq(sessionTable.userId, reviewer.id));
  }
}
