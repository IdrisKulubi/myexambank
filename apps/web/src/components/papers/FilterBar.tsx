"use client";

import { useState } from "react";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import {
  ArrowDownAZ,
  ArrowUpDown,
  CalendarArrowDown,
  CalendarArrowUp,
  Check,
  ChevronDown,
  CloudUpload,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { PaperFilters, PaperSort, SearchFacets } from "@/lib/api-client";
import { BEST_MATCH, SORT_OPTIONS, sortLabel } from "@/lib/paper-sort";
import { rememberSubject, useRecentSubjects } from "@/lib/recent-subjects";
import FadeScroll from "@/components/common/FadeScroll";

/*
 * Filters for the papers page, matching the app: a quiet row of pills under the
 * search field — Subject ⌄  Year ⌄  CATs — so filtering is the first step, no
 * typing needed.
 *  - Subject and Year open a panel anchored to their pill (a sheet in the app).
 *    Picking closes it at once: two clicks from the page to a filtered list.
 *  - A set pill fills with the brand blue and shows its value; its ⊗ clears it.
 *  - Counts come from the server with the other filters applied, so every option
 *    shows how many papers it leads to and dead ends never appear.
 *  - "Subject" = the letters at the start of a course code (BBT in BBT 3101).
 *  - Sort sits apart at the end of the row: it orders the list rather than
 *    narrowing it, so it never fills blue, and Clear leaves it alone.
 */

// A flex column capped to the space Headless UI measures below the pill, so only the list inside scrolls.
const PANEL =
  "z-40 flex max-h-[min(560px,var(--anchor-max-height,560px))] flex-col overflow-hidden rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-[0_24px_60px_-20px_rgba(16,24,40,0.35)] transition duration-150 ease-out [--anchor-gap:8px] [--anchor-padding:16px] focus:outline-hidden data-closed:-translate-y-1 data-closed:scale-[0.98] data-closed:opacity-0";

const PILL_BASE =
  "inline-flex h-10 items-center gap-1.5 rounded-full border font-montserrat text-[15px] font-semibold transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function pillClass(set: boolean) {
  return `${PILL_BASE} ${
    set
      ? "border-primary bg-primary text-white shadow-[0_6px_16px_-6px_rgba(13,135,225,0.7)]"
      : "border-[#EAECF0] bg-white text-gray-900 hover:border-primary/40"
  }`;
}

function PanelHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-3 shrink-0">
      <p className="font-montserrat text-xl font-bold tracking-tight text-gray-900">{title}</p>
      <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>
    </div>
  );
}

function Unavailable({ loading }: { loading: boolean }) {
  return (
    <p className="py-8 text-center text-sm text-gray-500">
      {loading ? "Loading…" : "Couldn't load the options. Check your connection and try again."}
    </p>
  );
}

/** A pill that opens a panel; when set it shows the value and a clear button. */
function PopoverPill({
  label,
  value,
  onClear,
  children,
}: {
  label: string;
  value?: string;
  onClear: () => void;
  children: (close: () => void) => React.ReactNode;
}) {
  const set = value !== undefined;
  return (
    <Popover className="relative shrink-0">
      <span className={`${pillClass(set)} pr-1`}>
        <PopoverButton
          className={`inline-flex h-full items-center gap-1.5 rounded-full pl-4 focus:outline-hidden ${set ? "pr-0.5" : "pr-3"}`}
          aria-label={set ? `${label}: ${value}` : label}
        >
          {set ? value : label}
          {!set && <ChevronDown className="h-4 w-4 text-gray-400" aria-hidden="true" />}
        </PopoverButton>
        {set && (
          <button
            type="button"
            onClick={onClear}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="grid h-8 w-8 place-items-center rounded-full text-white/90 hover:text-white"
          >
            <XCircle className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        )}
      </span>
      <PopoverPanel transition anchor="bottom start" className={`${PANEL} w-[min(360px,calc(100vw-32px))] origin-top-left`}>
        {({ close }) => <>{children(close)}</>}
      </PopoverPanel>
    </Popover>
  );
}

function SubjectPanel({
  facets,
  loading,
  selected,
  onPick,
}: {
  facets: SearchFacets | null;
  loading: boolean;
  selected?: string;
  onPick: (code: string | undefined) => void;
}) {
  const recent = useRecentSubjects();
  const [find, setFind] = useState("");
  const all = facets?.prefix ?? [];
  const q = find.trim().toUpperCase();
  const shown = q ? all.filter((s) => s.value.includes(q)) : all;
  const recentShown = q ? [] : recent.map((c) => all.find((s) => s.value === c)).filter((s) => !!s);

  function pick(code: string | undefined) {
    if (code) rememberSubject(code);
    onPick(code);
  }

  return (
    <>
      <PanelHeader title="Subject" subtitle="The letters at the start of a course code, like BBT in BBT 3101." />
      <label className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-gray-100 px-3">
        <Search className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
        <input
          autoFocus
          value={find}
          onChange={(e) => setFind(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && shown[0]) pick(shown[0].value);
          }}
          placeholder="Find a subject"
          aria-label="Find a subject"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-gray-900 uppercase placeholder:normal-case placeholder:text-gray-400 focus:outline-hidden"
        />
        {find && (
          <button type="button" onClick={() => setFind("")} aria-label="Clear" className="text-gray-400 hover:text-gray-600">
            <XCircle className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </label>

      {!facets ? (
        <Unavailable loading={loading} />
      ) : (
        <>
          {recentShown.length > 0 && (
            <>
              <p className="mt-4 mb-2 shrink-0 text-xs font-medium tracking-wide text-gray-500">RECENT</p>
              <div className="flex shrink-0 flex-wrap gap-2">
                {recentShown.map((s) => (
                  <button
                    key={s!.value}
                    type="button"
                    onClick={() => pick(s!.value)}
                    className={`${pillClass(s!.value === selected)} h-9 px-3.5 text-sm`}
                  >
                    {s!.value}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="mt-4 mb-2 flex shrink-0 items-end justify-between">
            <p className="text-xs font-medium tracking-wide text-gray-500">{q ? "MATCHES" : "ALL SUBJECTS"}</p>
            {selected && !q && (
              <button type="button" onClick={() => pick(undefined)} className="text-xs font-semibold text-primary hover:underline">
                Any subject
              </button>
            )}
          </div>
          {shown.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">No subject matches “{find}”.</p>
          ) : (
            <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#EAECF0] bg-white">
              <FadeScroll className="max-h-72">
                <ul className="divide-y divide-[#EAECF0]">
                  {shown.map((s) => (
                    <li key={s.value}>
                      <button
                        type="button"
                        onClick={() => pick(s.value)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-hidden"
                      >
                        <span className="flex-1 font-montserrat text-[15px] font-semibold text-gray-900">{s.value}</span>
                        <span className="text-sm text-gray-500 tabular-nums">
                          {s.count.toLocaleString()} {s.count === 1 ? "paper" : "papers"}
                        </span>
                        <span className="w-5">
                          {s.value === selected && <Check className="h-5 w-5 text-primary" aria-label="Selected" />}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </FadeScroll>
            </div>
          )}
        </>
      )}
    </>
  );
}

function YearPanel({
  facets,
  loading,
  selected,
  onPick,
}: {
  facets: SearchFacets | null;
  loading: boolean;
  selected?: number;
  onPick: (year: number | undefined) => void;
}) {
  return (
    <>
      <PanelHeader title="Year" subtitle="When the paper was sat." />
      {!facets ? (
        <Unavailable loading={loading} />
      ) : (
        <FadeScroll className="max-h-80">
          <div className="grid grid-cols-3 gap-2 pb-1">
            {selected !== undefined && (
              <button
                type="button"
                onClick={() => onPick(undefined)}
                className="col-span-3 rounded-xl bg-gray-100 py-2.5 font-montserrat text-[15px] font-semibold text-gray-900 transition-transform active:scale-[0.98] hover:bg-gray-200"
              >
                Any year
              </button>
            )}
            {facets.year.map((y) => {
              const on = y.value === selected;
              return (
                <button
                  key={y.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPick(y.value)}
                  className={`rounded-xl py-3 text-center transition-[transform,background-color] duration-150 active:scale-[0.97] ${
                    on ? "bg-primary text-white" : "bg-gray-100 text-gray-900 hover:bg-gray-200"
                  }`}
                >
                  <span className="block font-montserrat text-xl font-bold tracking-tight tabular-nums">{y.value}</span>
                  <span className={`block text-xs ${on ? "text-white/85" : "text-gray-500"}`}>
                    {y.count.toLocaleString()} {y.count === 1 ? "paper" : "papers"}
                  </span>
                </button>
              );
            })}
          </div>
        </FadeScroll>
      )}
    </>
  );
}

const SORT_ICON: Record<PaperSort | "best", LucideIcon> = {
  best: Sparkles,
  newest: CalendarArrowDown,
  oldest: CalendarArrowUp,
  added: CloudUpload,
  az: ArrowDownAZ,
};

/** One choice in the Sort menu: icon tile, title, a line on what it does, and a check. */
function SortRow({
  icon: Icon,
  title,
  subtitle,
  selected,
  onPick,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  selected: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        role="menuitemradio"
        aria-checked={selected}
        onClick={onPick}
        className="group flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-gray-50 focus-visible:bg-gray-50 focus-visible:outline-hidden"
      >
        <span
          className={`grid h-9 w-9 shrink-0 place-items-center rounded-[10px] transition-[transform,background-color,color] duration-150 group-active:scale-[0.92] ${
            selected ? "bg-primary text-white" : "bg-gray-100 text-gray-600"
          }`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-montserrat text-[15px] font-semibold tracking-[-0.01em] text-gray-900">{title}</span>
          <span className="block text-[13px] leading-snug text-gray-500">{subtitle}</span>
        </span>
        <span className="w-5 shrink-0">
          {selected && <Check className="h-5 w-5 text-primary" aria-label="Selected" />}
        </span>
      </button>
    </li>
  );
}

/**
 * Sort ⌄ — a pull-down anchored to its pill's right edge (it sits at the end of
 * the row), with the current order always visible on the pill itself.
 */
function SortPill({
  sort,
  searching,
  onPick,
}: {
  sort: PaperSort | undefined;
  /** There's a search query, so "Best match" is the default order. */
  searching: boolean;
  onPick: (sort: PaperSort | undefined) => void;
}) {
  const chosen = sort !== undefined && !(sort === "newest" && !searching);
  const current = sortLabel(sort, searching);
  return (
    <Popover className="relative ml-auto shrink-0">
      <PopoverButton
        aria-label={`Sort by: ${current}`}
        className={`${PILL_BASE} bg-white pr-3 pl-3.5 data-open:border-primary/40 ${
          chosen ? "border-primary/40 text-primary" : "border-[#EAECF0] text-gray-900 hover:border-primary/40"
        }`}
      >
        <ArrowUpDown className={`h-4 w-4 ${chosen ? "text-primary" : "text-gray-400"}`} aria-hidden="true" />
        <span className="font-medium text-gray-500">Sort:</span>
        {current}
        <ChevronDown
          className="h-4 w-4 text-gray-400 transition-transform duration-200 ease-out in-data-open:rotate-180"
          aria-hidden="true"
        />
      </PopoverButton>
      <PopoverPanel
        transition
        anchor="bottom end"
        className={`${PANEL} w-[min(320px,calc(100vw-32px))] origin-top-right p-2`}
      >
        {({ close }) => {
          const pick = (next: PaperSort | undefined) => {
            onPick(next);
            close();
          };
          return (
            <>
              <p className="px-3 pt-2 pb-1.5 text-xs font-medium tracking-wide text-gray-500">SORT BY</p>
              <ul role="menu" aria-label="Sort by" className="flex flex-col">
                {searching && (
                  <SortRow
                    icon={SORT_ICON.best}
                    title={BEST_MATCH.title}
                    subtitle={BEST_MATCH.subtitle}
                    selected={!sort}
                    onPick={() => pick(undefined)}
                  />
                )}
                {SORT_OPTIONS.map((o) => (
                  <SortRow
                    key={o.value}
                    icon={SORT_ICON[o.value]}
                    title={o.title}
                    subtitle={o.subtitle}
                    selected={sort === o.value || (!sort && !searching && o.value === "newest")}
                    // Newest is already the order when nothing is typed: keep the link clean.
                    onPick={() => pick(o.value === "newest" && !searching ? undefined : o.value)}
                  />
                ))}
              </ul>
            </>
          );
        }}
      </PopoverPanel>
    </Popover>
  );
}

export default function FilterBar({
  facets,
  loading,
  filters,
  searching,
  onChange,
}: {
  facets: SearchFacets | null;
  /** A request for the counts is in flight. */
  loading: boolean;
  filters: PaperFilters;
  /** A search query is typed (adds "Best match" to Sort). */
  searching: boolean;
  onChange: (next: PaperFilters) => void;
}) {
  const set = (patch: PaperFilters) => onChange({ ...filters, ...patch });
  const cats = facets?.kind.find((k) => k.value === "cat")?.count;
  const showCats = filters.kind === "cat" || (cats ?? 0) > 0;
  const active = Boolean(filters.prefix || filters.year !== undefined || filters.kind);

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
      <SlidersHorizontal
        className={`mr-1 h-[18px] w-[18px] ${active ? "text-primary" : "text-gray-400"}`}
        aria-hidden="true"
      />
      <PopoverPill label="Subject" value={filters.prefix} onClear={() => set({ prefix: undefined })}>
        {(close) => (
          <SubjectPanel
            facets={facets}
            loading={loading}
            selected={filters.prefix}
            onPick={(prefix) => {
              set({ prefix });
              close();
            }}
          />
        )}
      </PopoverPill>
      <PopoverPill
        label="Year"
        value={filters.year !== undefined ? String(filters.year) : undefined}
        onClear={() => set({ year: undefined })}
      >
        {(close) => (
          <YearPanel
            facets={facets}
            loading={loading}
            selected={filters.year}
            onPick={(year) => {
              set({ year });
              close();
            }}
          />
        )}
      </PopoverPill>
      {showCats && (
        <button
          type="button"
          aria-pressed={filters.kind === "cat"}
          onClick={() => set({ kind: filters.kind === "cat" ? undefined : "cat" })}
          className={`${pillClass(filters.kind === "cat")} px-4`}
        >
          CATs
          {filters.kind !== "cat" && cats !== undefined && (
            <span className="text-sm font-medium text-gray-400 tabular-nums">{cats}</span>
          )}
        </button>
      )}
      {active && (
        <button
          type="button"
          onClick={() => onChange({ sort: filters.sort })}
          className="inline-flex items-center gap-1 px-2 font-montserrat text-[15px] font-semibold text-primary hover:underline"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          Clear
        </button>
      )}
      <SortPill sort={filters.sort} searching={searching} onPick={(sort) => set({ sort })} />
    </div>
  );
}
