"use client";

import { useId } from "react";

interface Props {
  className?: string;
  /** Page colour. Defaults to navy ink. */
  page?: string;
  /** Lens colour. Defaults to brand blue. */
  lens?: string;
  title?: string;
}

/**
 * The MyExamHub mark (direction B3 "Pulled"): a page tilted back 8° with a level lens.
 * Inline SVG, so it is sharp at every size and never served from a stale image cache.
 * The mask id is unique per instance; the header renders the logo twice (one copy hidden).
 */
export default function BrandMark({ className, page = "#040218", lens = "#0D87E1", title }: Props) {
  const mask = `brand-mark-${useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <g transform="translate(0.9 1.3)">
        <defs>
          <mask id={mask} maskUnits="userSpaceOnUse" x="-20" y="-20" width="140" height="140">
            <rect x="-20" y="-20" width="140" height="140" fill="#fff" />
            <g transform="rotate(8 42 48)">
              <circle cx="62" cy="62" r="19.5" fill="#000" />
              <line x1="71.5" y1="71.5" x2="81" y2="81" stroke="#000" strokeWidth="16.5" strokeLinecap="round" />
            </g>
            <rect x="28" y="29" width="26" height="6" rx="3" fill="#000" />
            <rect x="28" y="41" width="16" height="6" rx="3" fill="#000" />
          </mask>
        </defs>
        <g transform="rotate(-8 42 48)">
          <rect x="18" y="16" width="48" height="64" rx="10" fill={page} mask={`url(#${mask})`} />
        </g>
        <g stroke={lens} fill="none" strokeLinecap="round">
          <circle cx="62" cy="62" r="12" strokeWidth="5.5" />
          <line x1="71.5" y1="71.5" x2="81" y2="81" strokeWidth="7" />
        </g>
      </g>
    </svg>
  );
}
