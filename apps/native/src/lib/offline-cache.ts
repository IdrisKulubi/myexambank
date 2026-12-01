import { Directory, File, Paths } from "expo-file-system";
import { dehydrate, hydrate, type DehydratedState, type QueryClient } from "@tanstack/react-query";

/*
 * Keeps the TanStack Query cache on the phone so the app opens with real
 * content when there is no internet: recent papers, course sittings, paper
 * details and the profile.
 *
 * Stored as one JSON file in the app's private document directory (never the
 * shared Downloads folder), so it is removed with the app and on sign-out.
 * Only metadata is cached here — PDFs are handled in download.ts.
 */

const VERSION = 1; // bump when a cached shape changes; old files are then ignored
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30; // drop anything older than 30 days
const WRITE_DELAY_MS = 1500;

/** Query keys worth keeping. Search results are skipped: they're cheap to redo and unbounded. */
function shouldPersist(key: readonly unknown[]) {
  const [root, kind] = key;
  if (root === "me" || root === "saved") return true;
  if (root === "papers") return kind !== "search";
  return false;
}

function cacheFile() {
  const dir = new Directory(Paths.document, "cache");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, "queries.json");
}

type Persisted = { v: number; savedAt: number; state: DehydratedState };

/** Loads the saved cache into the client. Call before the first render that uses queries. */
export async function restoreQueryCache(client: QueryClient) {
  try {
    const file = cacheFile();
    if (!file.exists) return;
    const parsed = JSON.parse(await file.text()) as Persisted;
    if (parsed.v !== VERSION || Date.now() - parsed.savedAt > MAX_AGE_MS) return;
    hydrate(client, parsed.state);
  } catch {
    // Corrupt or unreadable cache is just a cold start.
  }
}

/** Saves the cache (debounced) whenever it changes. Returns an unsubscribe function. */
export function persistQueryCache(client: QueryClient) {
  let timer: ReturnType<typeof setTimeout> | null = null;

  const write = () => {
    timer = null;
    try {
      const state = dehydrate(client, {
        shouldDehydrateQuery: (q) => q.state.status === "success" && shouldPersist(q.queryKey),
      });
      const payload: Persisted = { v: VERSION, savedAt: Date.now(), state };
      cacheFile().write(JSON.stringify(payload));
    } catch {
      // Disk full / transient — the in-memory cache still works.
    }
  };

  const unsubscribe = client.getQueryCache().subscribe(() => {
    if (!timer) timer = setTimeout(write, WRITE_DELAY_MS);
  });

  return () => {
    unsubscribe();
    if (timer) {
      clearTimeout(timer);
      write();
    }
  };
}

/** Removes the saved cache (sign-out / account deletion). */
export function clearQueryCache() {
  try {
    const file = cacheFile();
    if (file.exists) file.delete();
  } catch {
    // nothing to clear
  }
}
