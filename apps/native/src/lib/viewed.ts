import { useSyncExternalStore } from "react";
import { Directory, File, Paths } from "expo-file-system";

/*
 * Papers opened on this phone, so a course's sittings can mark what you've
 * already practised. One small JSON file in the app's private documents (like
 * offline-cache.ts); it's a convenience, so any read/write failure is ignored.
 */

const MAX = 500;
const listeners = new Set<() => void>();
let ids: string[] = [];
let loaded = false;

function file() {
  const dir = new Directory(Paths.document, "cache");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, "viewed.json");
}

function emit() {
  listeners.forEach((l) => l());
}

/** Reads the saved list once; later calls are no-ops. */
export async function loadViewed() {
  if (loaded) return;
  loaded = true;
  try {
    const f = file();
    if (!f.exists) return;
    const parsed: unknown = JSON.parse(await f.text());
    if (Array.isArray(parsed)) {
      ids = parsed.filter((x): x is string => typeof x === "string").slice(0, MAX);
      emit();
    }
  } catch {
    // unreadable file: start fresh
  }
}

export function markViewed(id: string) {
  if (ids[0] === id) return;
  ids = [id, ...ids.filter((x) => x !== id)].slice(0, MAX);
  emit();
  try {
    file().write(JSON.stringify(ids));
  } catch {
    // keep it in memory for this session
  }
}

/** Removes the list (used on sign-out alongside the other caches). */
export function clearViewed() {
  ids = [];
  emit();
  try {
    const f = file();
    if (f.exists) f.delete();
  } catch {
    // nothing to clear
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  void loadViewed();
  return () => {
    listeners.delete(cb);
  };
}

const getSnapshot = () => ids;

/** Ids of papers opened on this phone, newest first. */
export function useViewedIds(): string[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
