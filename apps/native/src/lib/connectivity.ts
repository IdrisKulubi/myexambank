import { useSyncExternalStore } from "react";
import { onlineManager } from "@tanstack/react-query";

/*
 * Are we able to reach our API?
 *
 * No native network module is needed: the API client reports what it sees
 * (a fetch that throws = offline, any HTTP response = online), and we also
 * probe when the app returns to the foreground or the user taps "Try again".
 * That is the signal that matters anyway — "connected to Wi-Fi with no
 * internet" is offline for us.
 */

let online = true;
const listeners = new Set<() => void>();

export function isOnline() {
  return online;
}

export function setOnline(next: boolean) {
  if (next === online) return;
  online = next;
  // Lets TanStack Query resume paused queries the moment we're back.
  onlineManager.setOnline(next);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Re-renders when connectivity flips. */
export function useIsOnline() {
  return useSyncExternalStore(subscribe, isOnline, isOnline);
}

/** Cheap reachability check. Any HTTP response (even 404) means the network works. */
export async function probeConnection(baseUrl: string, timeoutMs = 5000): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(baseUrl || "https://example.com", { method: "HEAD", signal: controller.signal });
    setOnline(true);
    return true;
  } catch {
    setOnline(false);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
