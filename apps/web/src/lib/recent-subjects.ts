"use client";

import { useSyncExternalStore } from "react";

/**
 * The last few subject codes picked in the filter (e.g. BBT, ICS), shown on top
 * of the subject picker. Per browser in localStorage; a convenience, so every
 * read/write tolerates storage being blocked. Mirrors apps/native/src/lib/recent-subjects.ts.
 */

const KEY = "myexamhub-recent-subjects";
const MAX = 4;
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function load(): string[] {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, MAX) : [];
  } catch {
    cache = [];
  }
  return cache;
}

export function rememberSubject(code: string) {
  cache = [code, ...load().filter((c) => c !== code)].slice(0, MAX);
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

export function useRecentSubjects(): string[] {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}
