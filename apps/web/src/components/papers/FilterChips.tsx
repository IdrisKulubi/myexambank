"use client";

import { X } from "lucide-react";
import type { Paper, PaperFilters, SearchFacets } from "@/lib/api-client";

const KIND_LABEL: Record<Paper["kind"], string> = { exam: "Exams", cat: "CATs", other: "Other" };

function Chip({
  label,
  count,
  selected,
  onClick,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-montserrat text-sm font-medium transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        selected
          ? "border-primary bg-primary text-white shadow-[0_4px_12px_-4px_rgba(13,135,225,0.6)]"
          : "border-[#EAECF0] bg-white text-gray-700 hover:border-primary/40 hover:text-gray-900"
      }`}
    >
      {label}
      {count !== undefined && (
        <span className={`text-xs tabular-nums ${selected ? "text-white/80" : "text-gray-400"}`}>
          {count.toLocaleString()}
        </span>
      )}
      {selected && <X className="-mr-1 h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="hidden w-24 shrink-0 font-montserrat text-xs font-semibold uppercase tracking-wider text-gray-500 sm:block">
        {label}
      </span>
      {/* Scrolls sideways on narrow screens; the edges fade so the overflow reads as "more". */}
      <div
        role="group"
        aria-label={label}
        className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 py-1 [mask-image:linear-gradient(90deg,transparent,#000_8px,#000_calc(100%-24px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Type, year and programme chips. Counts come from the server and already
 * reflect the other active filters; a chip with nothing behind it is hidden
 * unless it is the one selected (so it can always be turned off).
 */
export default function FilterChips({
  facets,
  filters,
  onChange,
}: {
  facets: SearchFacets | null;
  filters: PaperFilters;
  onChange: (next: PaperFilters) => void;
}) {
  if (!facets) return null;

  const toggle = <K extends keyof PaperFilters>(key: K, value: PaperFilters[K]) =>
    onChange({ ...filters, [key]: filters[key] === value ? undefined : value });

  const kinds = facets.kind.length > 1 || filters.kind ? facets.kind : [];
  const kindSelectedMissing = filters.kind && !kinds.some((k) => k.value === filters.kind);
  const yearSelectedMissing = filters.year !== undefined && !facets.year.some((y) => y.value === filters.year);
  const prefixSelectedMissing = filters.prefix && !facets.prefix.slice(0, 24).some((p) => p.value === filters.prefix);
  const active = Boolean(filters.kind || filters.year !== undefined || filters.prefix);

  return (
    <div className="mt-5 space-y-2.5">
      {(kinds.length > 0 || kindSelectedMissing) && (
        <Row label="Type">
          {kinds.map((k) => (
            <Chip
              key={k.value}
              label={KIND_LABEL[k.value]}
              count={k.count}
              selected={filters.kind === k.value}
              onClick={() => toggle("kind", k.value)}
            />
          ))}
          {kindSelectedMissing && filters.kind && (
            <Chip label={KIND_LABEL[filters.kind]} count={0} selected onClick={() => toggle("kind", filters.kind)} />
          )}
        </Row>
      )}
      {(facets.year.length > 0 || yearSelectedMissing) && (
        <Row label="Year">
          {yearSelectedMissing && (
            <Chip label={String(filters.year)} count={0} selected onClick={() => toggle("year", filters.year)} />
          )}
          {facets.year.map((y) => (
            <Chip
              key={y.value}
              label={String(y.value)}
              count={y.count}
              selected={filters.year === y.value}
              onClick={() => toggle("year", y.value)}
            />
          ))}
        </Row>
      )}
      {(facets.prefix.length > 1 || filters.prefix) && (
        <Row label="Programme">
          {prefixSelectedMissing && filters.prefix && (
            <Chip label={filters.prefix} count={0} selected onClick={() => toggle("prefix", filters.prefix)} />
          )}
          {/* The server sends every subject (the app's picker lists them all); chips show the biggest. */}
          {facets.prefix.slice(0, 24).map((p) => (
            <Chip
              key={p.value}
              label={p.value}
              count={p.count}
              selected={filters.prefix === p.value}
              onClick={() => toggle("prefix", p.value)}
            />
          ))}
        </Row>
      )}
      {active && (
        <div className="flex sm:pl-[108px]">
          <button
            type="button"
            onClick={() => onChange({})}
            className="font-montserrat text-sm font-semibold text-primary hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
