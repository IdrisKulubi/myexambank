import { API_URL } from "./auth-client";

/**
 * Public pages and contact details opened from the Me tab.
 * Keep SUPPORT_EMAIL in sync with apps/web/src/lib/site.ts.
 * TODO before App Store submission: replace with a real, monitored inbox.
 */
export const SUPPORT_EMAIL = "support@myexamhub.app";

export const PRIVACY_URL = `${API_URL}/privacy`;
export const TERMS_URL = `${API_URL}/terms`;
