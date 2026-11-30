"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DEMO_COURSES } from "@/lib/demo-papers";

/*
 * Sign-in hero: the product demonstrating itself. A search field types a real
 * course code, that course's latest sittings appear, then it clears and moves
 * on to the next course. "Show, don't tell."
 *  - prefers-reduced-motion: one course shown statically, no typing.
 *  - Pauses while the tab is hidden.
 *  - Screen readers get one sentence instead of the animation.
 */

const TYPE_MS = 95;
const DELETE_MS = 35;
const HOLD_MS = 2800;

type ResultsState = "none" | "in" | "out";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(REDUCED_QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

function usePageVisible() {
  return useSyncExternalStore(
    (onChange) => {
      document.addEventListener("visibilitychange", onChange);
      return () => document.removeEventListener("visibilitychange", onChange);
    },
    () => document.visibilityState === "visible",
    () => true,
  );
}

export default function LiveSearchDemo() {
  const reduced = usePrefersReducedMotion();
  const visible = usePageVisible();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [results, setResults] = useState<ResultsState>("none");

  useEffect(() => {
    if (reduced || !visible) return;

    const code = DEMO_COURSES[index].code;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));

    // Start each cycle clean (also after resuming from a hidden tab mid-cycle).
    at(0, () => {
      setTyped("");
      setResults("none");
    });
    let t = 350;
    for (let i = 1; i <= code.length; i++) at((t += TYPE_MS), () => setTyped(code.slice(0, i)));
    at((t += 180), () => setResults("in"));
    at((t += HOLD_MS), () => setResults("out"));
    at((t += 160), () => setResults("none"));
    for (let i = code.length - 1; i >= 0; i--) at((t += DELETE_MS), () => setTyped(code.slice(0, i)));
    at(t + 250, () => setIndex((n) => (n + 1) % DEMO_COURSES.length));

    return () => timers.forEach(clearTimeout);
  }, [index, visible, reduced]);

  // Reduced motion: a single static example, derived at render time.
  const course = DEMO_COURSES[reduced ? 0 : index];
  const typedText = reduced ? course.code : typed;
  const resultsState: ResultsState = reduced ? "in" : results;

  return (
    <div role="img" aria-label="Example: searching a course code shows every past sitting of that course.">
      <div aria-hidden="true" className="flex h-[46px] items-center gap-2 rounded-xl bg-[#f2f2f7] px-3">
        <svg viewBox="0 0 24 24" className="h-[17px] w-[17px] shrink-0 text-[#8e8e93]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span className={`text-[17px] tracking-[-0.01em] ${typedText ? "text-[#1d1d1f]" : "text-[#8e8e93]"}`}>
          {typedText || "Course code or name"}
        </span>
        {typedText && <span className="-ml-1.5 h-5 w-0.5 rounded-full bg-primary motion-safe:animate-blink" />}
      </div>

      {/* Fixed height so the page never jumps as results come and go. */}
      <div aria-hidden="true" className="mt-2.5 h-[214px]">
        {resultsState !== "none" && (
          <div
            key={course.code}
            className={`space-y-2 transition-opacity duration-150 ${resultsState === "out" ? "opacity-0" : "opacity-100"}`}
          >
            {course.sittings.map((sitting, i) => (
              <div
                key={sitting}
                className="flex items-center gap-3 rounded-[14px] border border-black/10 bg-white px-3 py-2.5 motion-safe:animate-row"
                style={{ animationDelay: `${i * 80}ms` }}
              >
                <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px] bg-primary/10 text-primary">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold text-primary">{course.code}</span>
                  <span className="block truncate text-[15px] font-medium text-[#1d1d1f]">{course.name}</span>
                </span>
                <span className="shrink-0 text-[13px] text-[#6e6e73]">{sitting}</span>
              </div>
            ))}
            <p className="ml-1 text-[13px] text-[#6e6e73] motion-safe:animate-row" style={{ animationDelay: "260ms" }}>
              {course.paperCount} papers for {course.code}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
