"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import {
  listPapers,
  searchPapersWithFacets,
  type Paper,
  type PaperFilters,
  type SearchFacets,
} from "@/lib/api-client";
import PaperRow from "./PaperRow";
import LogoLoader from "@/components/common/LogoLoader";
import FilterBar from "./FilterBar";
import { sortTitle } from "@/lib/paper-sort";

const PAGE_SIZE = 30;
const RESULT_LIMIT = 50;

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

function ListShell({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-montserrat text-lg font-semibold text-gray-900">
        {title}
      </h2>
      <div className="overflow-hidden rounded-xl border border-[#EAECF0] bg-white shadow-sm">
        {children}
      </div>
    </section>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return <p className="px-6 py-10 text-center text-gray-500">{children}</p>;
}

function Loading({ label }: { label: string }) {
  return (
    <div className="flex justify-center px-6 py-10">
      <LogoLoader size={48} label={label} />
    </div>
  );
}

const KIND_TITLE: Record<Paper["kind"], string> = { exam: "Exams", cat: "CATs", other: "Other papers" };

function describe(q: string, f: PaperFilters): string {
  const parts = [f.prefix, f.kind ? KIND_TITLE[f.kind] : null, f.year ? String(f.year) : null].filter(Boolean);
  const order = f.sort ? ` · ${sortTitle(f.sort)}` : "";
  if (q) return (parts.length ? `Results for “${q}” · ${parts.join(" · ")}` : `Results for “${q}”`) + order;
  return (parts.length ? parts.join(" · ") : "All papers") + order;
}

function Results({
  q,
  filters,
  papers,
  error,
  loading,
}: {
  q: string;
  filters: PaperFilters;
  papers: Paper[] | null;
  error: string | null;
  loading: boolean;
}) {
  return (
    <ListShell title={describe(q, filters)}>
      {loading ? (
        <Loading label="Searching" />
      ) : error ? (
        <Message>{error}</Message>
      ) : papers && papers.length === 0 ? (
        <Message>
          {q
            ? `No papers match “${q}” with these filters. Try removing a filter, or a course code like BBIT 1103.`
            : "No papers match these filters. Try removing one."}
        </Message>
      ) : (
        <>
          <ul className="divide-y divide-[#EAECF0]">
            {papers?.map((p) => <PaperRow key={p.id} paper={p} />)}
          </ul>
          {papers && papers.length >= RESULT_LIMIT && (
            <p className="border-t border-[#EAECF0] px-6 py-3 text-center text-sm text-gray-500">
              Showing the first {RESULT_LIMIT}. Pick a subject or year to narrow it down.
            </p>
          )}
        </>
      )}
    </ListShell>
  );
}

function LatestPapers() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load(cursor: string | null) {
    setLoading(true);
    setError(null);
    try {
      const res = await listPapers({ cursor, limit: PAGE_SIZE });
      setPapers((prev) => (cursor ? [...prev, ...res.papers] : res.papers));
      setNextCursor(res.nextCursor);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load papers");
    } finally {
      setLoading(false);
    }
  }

  // Initial page (loading already starts as true).
  useEffect(() => {
    let cancelled = false;
    listPapers({ limit: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        setPapers(res.papers);
        setNextCursor(res.nextCursor);
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Could not load papers");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ListShell title="Latest papers">
      {papers.length > 0 && (
        <ul className="divide-y divide-[#EAECF0]">
          {papers.map((p) => (
            <PaperRow key={p.id} paper={p} />
          ))}
        </ul>
      )}
      {error ? (
        <div className="flex flex-col items-center gap-3 px-6 py-8">
          <p className="text-gray-500">{error}</p>
          <button
            type="button"
            onClick={() => void load(papers.length ? nextCursor : null)}
            className="text-sm font-semibold text-primary hover:underline"
          >
            Try again
          </button>
        </div>
      ) : loading && papers.length === 0 ? (
        <Loading label="Loading papers" />
      ) : papers.length === 0 ? (
        <Message>No papers yet.</Message>
      ) : nextCursor ? (
        <div className="flex justify-center border-t border-[#EAECF0] p-4">
          <button
            type="button"
            onClick={() => void load(nextCursor)}
            disabled={loading}
            className="inline-flex min-h-[38px] min-w-[118px] items-center justify-center rounded-lg border border-primary px-5 py-2 font-montserrat text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-white disabled:hover:bg-transparent disabled:hover:text-primary"
          >
            {loading ? <LogoLoader size={22} label="Loading more papers" /> : "Load more"}
          </button>
        </div>
      ) : null}
    </ListShell>
  );
}

export type BrowserInitial = { q?: string } & PaperFilters;

/** Keeps the address bar in step with the search, so a filtered list can be shared or reloaded. */
function syncUrl(q: string, f: PaperFilters) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (f.kind) params.set("kind", f.kind);
  if (f.year) params.set("year", String(f.year));
  if (f.prefix) params.set("prefix", f.prefix);
  if (f.sort) params.set("sort", f.sort);
  const qs = params.toString();
  const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
  if (url !== `${window.location.pathname}${window.location.search}`) {
    window.history.replaceState(window.history.state, "", url);
  }
}

export default function PapersBrowser({ initial = {} }: { initial?: BrowserInitial }) {
  const [query, setQuery] = useState(initial.q ?? "");
  const [filters, setFilters] = useState<PaperFilters>({
    kind: initial.kind,
    year: initial.year,
    prefix: initial.prefix,
    sort: initial.sort,
  });
  const debounced = useDebounced(query.trim(), 300);
  // A chosen order also swaps the paged "Latest papers" list for a sorted one.
  const active = Boolean(
    debounced || filters.kind || filters.year !== undefined || filters.prefix || filters.sort,
  );
  const key = JSON.stringify([debounced, filters.kind, filters.year, filters.prefix, filters.sort]);

  const [result, setResult] = useState<{
    key: string;
    papers: Paper[] | null;
    error: string | null;
  }>({ key: "", papers: null, error: null });
  // Kept across requests so the chips don't flicker while a new search loads.
  const [facets, setFacets] = useState<SearchFacets | null>(null);

  useEffect(() => {
    syncUrl(debounced, filters);
    let cancelled = false;
    searchPapersWithFacets({
      q: debounced || undefined,
      ...filters,
      // Without a query or filter only the chip counts are needed; the list below pages itself.
      limit: active ? RESULT_LIMIT : 1,
    })
      .then((res) => {
        if (cancelled) return;
        setFacets(res.facets);
        setResult({ key, papers: res.papers, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setResult({ key, papers: null, error: err instanceof Error ? err.message : "Search failed" });
      });
    return () => {
      cancelled = true;
    };
    // `key` captures debounced + filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const loading = result.key !== key;

  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by course code or name, e.g. BEE 3102"
          aria-label="Search papers"
          autoFocus
          className="block w-full rounded-xl border border-gray-300 bg-white py-3.5 pl-12 pr-12 text-base text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/30 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:text-gray-600"
            aria-label="Clear search"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <FilterBar
        facets={facets}
        loading={loading}
        filters={filters}
        searching={!!debounced}
        onChange={setFilters}
      />

      {active && (
        <Results
          q={debounced}
          filters={filters}
          papers={result.papers}
          error={result.error}
          loading={loading}
        />
      )}
      {/* Kept mounted so clearing the search keeps the loaded pages. */}
      <div hidden={active}>
        <LatestPapers />
      </div>
    </div>
  );
}
