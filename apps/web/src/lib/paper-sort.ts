import type { PaperSort } from "@/lib/api-client";

/** Sort choices for the papers list, in menu order. Mirrors apps/native/src/lib/paper-sort.ts. */
export const SORT_OPTIONS: { value: PaperSort; title: string; short: string; subtitle: string }[] = [
  { value: "newest", title: "Newest first", short: "Newest", subtitle: "Most recent year sat at the top" },
  { value: "oldest", title: "Oldest first", short: "Oldest", subtitle: "Earliest year sat at the top" },
  { value: "added", title: "Recently added", short: "Recently added", subtitle: "Latest uploads at the top" },
  { value: "az", title: "Course code A–Z", short: "A–Z", subtitle: "Grouped by course, newest first" },
];

export const BEST_MATCH = { title: "Best match", short: "Best match", subtitle: "Closest to what you typed" };

export function isSort(v: unknown): v is PaperSort {
  return v === "newest" || v === "oldest" || v === "added" || v === "az";
}

/** What the list is ordered by: best match when searching with no choice made, newest otherwise. */
export function sortLabel(sort: PaperSort | undefined, searching: boolean): string {
  if (!sort) return searching ? BEST_MATCH.short : "Newest";
  return SORT_OPTIONS.find((o) => o.value === sort)!.short;
}

/** Long title, for the results heading. */
export function sortTitle(sort: PaperSort): string {
  return SORT_OPTIONS.find((o) => o.value === sort)!.title;
}
