"use client";

import { useSyncExternalStore } from "react";

/**
 * Papers this browser has opened, so course timelines can mark what you've
 * already practised. Kept per browser in localStorage (a convenience, not
 * account data); every read/write tolerates storage being blocked.
 */

const KEY = "myexamhub-viewed";
const MAX = 500; // newest kept; plenty for a degree's worth of papers
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function load(): string[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}

export function markViewed(id: string) {
  const ids = load();
  if (ids[0] === id) return;
  cache = [id, ...ids.filter((x) => x !== id)].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // storage blocked: keep it for this page view
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

const EMPTY: string[] = [];

/** Ids of papers opened in this browser (empty during server render). */
export function useViewedIds(): string[] {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}
