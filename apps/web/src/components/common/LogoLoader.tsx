import { useId } from "react";

interface Props {
  /** Rendered width and height in px. */
  size?: number;
  /** Read by screen readers. */
  label?: string;
  className?: string;
}

/**
 * The MyExamHub mark as a loading indicator: the lens sweeps across the tilted
 * page, searching. The gap cut around the lens moves with it, so the mark keeps
 * its shape the whole time. Motion lives in globals.css (`.logo-scan`) and
 * falls back to a gentle pulse under prefers-reduced-motion.
 */
export default function LogoLoader({ size = 48, label = "Loading", className = "" }: Props) {
  const mask = `logo-loader-${useId().replace(/:/g, "")}`;

  return (
    <span role="status" aria-label={label} className={`inline-flex ${className}`}>
      <svg
        className="logo-loader"
        width={size}
        height={size}
        viewBox="0 0 100 100"
        aria-hidden="true"
        focusable="false"
      >
        <g transform="translate(0.9 1.3)">
          <defs>
            <mask id={mask} maskUnits="userSpaceOnUse" x="-40" y="-40" width="180" height="180">
              <rect x="-40" y="-40" width="180" height="180" fill="#fff" />
              {/* Undo the page tilt so the lens cut-out lines up with the level lens. */}
              <g transform="rotate(8 42 48)">
                <g className="logo-scan">
                  <circle cx="62" cy="62" r="19.5" fill="#000" />
                  <line x1="71.5" y1="71.5" x2="81" y2="81" stroke="#000" strokeWidth="16.5" strokeLinecap="round" />
                </g>
              </g>
              <rect x="28" y="29" width="26" height="6" rx="3" fill="#000" />
              <rect x="28" y="41" width="16" height="6" rx="3" fill="#000" />
            </mask>
          </defs>
          <g transform="rotate(-8 42 48)">
            <rect x="18" y="16" width="48" height="64" rx="10" className="fill-[#040218]" mask={`url(#${mask})`} />
          </g>
          <g className="logo-scan stroke-primary" fill="none" strokeLinecap="round">
            <circle cx="62" cy="62" r="12" strokeWidth="5.5" />
            <line x1="71.5" y1="71.5" x2="81" y2="81" strokeWidth="7" />
          </g>
        </g>
      </svg>
    </span>
  );
}
