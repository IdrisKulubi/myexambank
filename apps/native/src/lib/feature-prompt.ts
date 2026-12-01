import * as SecureStore from "expo-secure-store";

/*
 * Twice-a-day feature-request prompt: one slot in the morning, one in the evening.
 * A slot is "shown" the first time the app is opened (or foregrounded) during it,
 * and remembered on the device so it never repeats within that slot.
 */

const KEY = "feature_prompt_last_slot";

export const MORNING_START = 6; // 06:00–11:59
export const EVENING_START = 17; // 17:00–22:59
const EVENING_END = 23;

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** e.g. "2026-12-01-am", or null outside both windows (afternoon, late night). */
export function currentSlot(now = new Date()): string | null {
  const h = now.getHours();
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (h >= MORNING_START && h < 12) return `${day}-am`;
  if (h >= EVENING_START && h < EVENING_END) return `${day}-pm`;
  return null;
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
