import { useSyncExternalStore } from "react";
import * as SecureStore from "expo-secure-store";

/*
 * The last few subject codes a student filtered by (e.g. BBT, ICS), shown at
 * the top of the subject picker so their own units are one tap away.
 * Tiny list in SecureStore; failures are ignored (it's a convenience).
 */

const KEY = "myexambank_recent_subjects";
const MAX = 4;
const listeners = new Set<() => void>();
let recent: string[] = [];
let loaded = false;

function emit() {
  listeners.forEach((l) => l());
}

async function load() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      recent = parsed.filter((x): x is string => typeof x === "string").slice(0, MAX);
      emit();
    }
  } catch {
    // start empty
  }
}

export function rememberSubject(code: string) {
  recent = [code, ...recent.filter((c) => c !== code)].slice(0, MAX);
  emit();
  SecureStore.setItemAsync(KEY, JSON.stringify(recent)).catch(() => undefined);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  void load();
  return () => {
    listeners.delete(cb);
  };
}

const snapshot = () => recent;

export function useRecentSubjects(): string[] {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
