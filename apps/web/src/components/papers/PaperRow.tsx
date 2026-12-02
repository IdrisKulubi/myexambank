import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import type { Paper } from "@/lib/api-client";

export function KindBadge({ kind }: { kind: Paper["kind"] }) {
  if (kind === "exam") return null;
  return (
    <span
      className={
        kind === "cat"
          ? "inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800"
          : "inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700"
      }
    >
      {kind === "cat" ? "CAT" : "Other"}
    </span>
  );
}

export function paperSitting(paper: Paper): string | null {
  return (
    paper.sitting ??
    ([paper.month, paper.year].filter(Boolean).join(" ") || null)
  );
}

export default function PaperRow({
  paper,
  highlight,
  viewed,
}: {
  paper: Paper;
  highlight?: boolean;
  /** Opened before in this browser. */
  viewed?: boolean;
}) {
  const sitting = paperSitting(paper);
  return (
    <li>
      <Link
        href={`/papers/${paper.id}`}
        className={`group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-[#F0F7FD] sm:px-6 ${
          highlight ? "bg-[#F0F7FD]" : ""
        }`}
      >
        <div className="w-24 shrink-0">
          <span className="font-montserrat text-sm font-semibold text-primary">
            {paper.courseCode ?? "—"}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-montserrat text-base font-medium text-gray-900">
            {paper.courseName}
          </p>
          <div className="mt-0.5 flex items-center gap-2 text-sm text-gray-500">
            {sitting && <span>{sitting}</span>}
            <KindBadge kind={paper.kind} />
            {viewed && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Opened
              </span>
            )}
          </div>
        </div>
        <ChevronRight
          className="h-5 w-5 shrink-0 text-gray-300 transition-colors group-hover:text-primary"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}
