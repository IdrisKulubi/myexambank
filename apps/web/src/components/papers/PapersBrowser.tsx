"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import {
  listPapers,
  searchPapers,
  type Paper,
} from "@/lib/api-client";
import PaperRow from "./PaperRow";
import LogoLoader from "@/components/common/LogoLoader";

const PAGE_SIZE = 30;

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

function SearchResults({ q }: { q: string }) {
  const [state, setState] = useState<{
    q: string;
    papers: Paper[] | null;
    error: string | null;
  }>({ q, papers: null, error: null });

  useEffect(() => {
    let cancelled = false;
    searchPapers({ q, limit: 50 })
      .then(({ papers }) => {
        if (!cancelled) setState({ q, papers, error: null });
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setState({
            q,
            papers: null,
            error: err instanceof Error ? err.message : "Search failed",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [q]);

  const loading = state.q !== q || (!state.papers && !state.error);

  return (
    <ListShell title={`Results for “${q}”`}>
      {loading ? (
        <Loading label="Searching" />
      ) : state.error ? (
        <Message>{state.error}</Message>
      ) : state.papers && state.papers.length === 0 ? (
        <Message>
          No papers match “{q}”. Try a course code like BEE 3102 or part of the
          course name.
        </Message>
      ) : (
        <ul className="divide-y divide-[#EAECF0]">
          {state.papers?.map((p) => <PaperRow key={p.id} paper={p} />)}
        </ul>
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

export default function PapersBrowser() {
  const [query, setQuery] = useState("");
  const debounced = useDebounced(query.trim(), 300);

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

      {debounced && <SearchResults q={debounced} />}
      {/* Kept mounted so clearing the search keeps the loaded pages. */}
      <div hidden={!!debounced}>
        <LatestPapers />
      </div>
    </div>
  );
}
