"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A box whose content scrolls inside it, with soft edges like the app's
 * FadingScrollBox: rows dissolve into the surface and pass under a gentle dark
 * shade at the top and bottom. Both use cosine-eased stops (see .fade-edge in
 * globals.css), so there is no visible line, and each edge only shows when
 * there is more to scroll that way.
 */
export default function FadeScroll({
  className,
  children,
}: {
  /** Height limit for the scrolling area, e.g. "max-h-80". It also shrinks to fit a flex parent. */
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.scrollTop > 1;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    setEdges((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [update]);

  return (
    <div className="relative flex min-h-0 flex-col">
      <div
        ref={ref}
        onScroll={update}
        className={`min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] ${className ?? ""}`}
      >
        <div>{children}</div>
      </div>
      <div aria-hidden="true" className={`fade-edge fade-edge-top ${edges.top ? "opacity-100" : "opacity-0"}`} />
      <div aria-hidden="true" className={`fade-edge fade-edge-bottom ${edges.bottom ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
}
