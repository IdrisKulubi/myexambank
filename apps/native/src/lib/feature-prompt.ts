import * as SecureStore from "expo-secure-store";

/*
 * Once-a-day feature-request prompt, in the evening only. The slot is "shown" the
 * first time the app is opened (or foregrounded) during it, and remembered on the
 * device so it never repeats that day. Students can always ask any time from the
 * Papers "+" menu, so this is just a gentle nudge.
 */

const KEY = "feature_prompt_last_slot";

export const EVENING_START = 17; // 17:00–22:59
const EVENING_END = 23;

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** e.g. "2026-12-01-pm" during the evening window, otherwise null. */
export function currentSlot(now = new Date()): string | null {
  const h = now.getHours();
  if (h < EVENING_START || h >= EVENING_END) return null;
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-pm`;
}

/** The slot to prompt for right now, or null if there is none or it was already shown. */
export async function dueSlot(): Promise<string | null> {
  const slot = currentSlot();
  if (!slot) return null;
  try {
    return (await SecureStore.getItemAsync(KEY)) === slot ? null : slot;
  } catch {
    return null; // storage unavailable: better to skip than to nag on every open
  }
}

export async function markSlotShown(slot: string) {
  try {
    await SecureStore.setItemAsync(KEY, slot);
  } catch {
    // ignore
  }
}

// ---- Optional contact number on requests (kept on this phone to prefill next time) ----

const PHONE_KEY = "feature_request_phone";

/** Same rule as the API: digits with optional +, spaces, dashes or brackets. */
export const PHONE_RE = /^\+?[0-9][0-9 ()-]{6,22}$/;

export async function getSavedPhone(): Promise<string | null> {
  return SecureStore.getItemAsync(PHONE_KEY).catch(() => null);
}

export async function savePhone(phone: string): Promise<void> {
  await (phone
    ? SecureStore.setItemAsync(PHONE_KEY, phone)
    : SecureStore.deleteItemAsync(PHONE_KEY)
  ).catch(() => undefined);
}
