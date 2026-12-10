"use client";

import "./survey.css";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import {
  ArrowLeftRight,
  Bell,
  Briefcase,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  FileText,
  Inbox,
  Mail,
  MinusCircle,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { getSurveyDue, submitSurvey, type SurveySubmission } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { OPPORTUNITIES_V1 } from "@/lib/surveys";

/*
 * "Would you want your school's opportunities here?" on the web.
 *
 * Shown once to each signed-in student who hasn't answered, at the papers pages:
 *  - Clicking any link to /papers… (header, hero, footer, menus) holds the click,
 *    opens the survey, and continues to that page when they finish.
 *  - Already on a papers page (signed in on the way, e.g. "sign in to open this
 *    paper" then sent back; a bookmark; a Google result; back/forward): it opens
 *    right there, and they stay on the page when they finish.
 * It can't be dismissed: the only way on is to answer. Signing out closes it, and
 * it re-checks when the tab comes back into view, so answering in one tab stops it
 * in the others. Same steps and option keys as the app
 * (apps/native/src/components/OpportunitiesSurvey.tsx) and the API (lib/surveys.ts).
 */

const KEY = OPPORTUNITIES_V1.key;
const PAPERS_PATH = /^\/papers(\/|$)/;

export default function OpportunitiesSurveyGate() {
  const { data: session } = useSession();
  const userId = session?.user.id;
  const router = useRouter();
  const pathname = usePathname();
  // The user the survey is due for (so signing out or switching account resets it).
  const [dueFor, setDueFor] = useState<string | null>(null);
  const due = !!userId && dueFor === userId;
  // Set when a click to /papers was held: where to go after the survey.
  const [target, setTarget] = useState<string | null>(null);
  // Answered in this tab: ignore re-checks that race the save.
  const answered = useRef(false);

  const onPapers = !!pathname && PAPERS_PATH.test(pathname);
  const open = due && (target !== null || onPapers);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const check = () =>
      getSurveyDue(KEY)
        .then(({ due }) => !cancelled && !answered.current && setDueFor(due ? userId : null))
        .catch(() => undefined); // unknown means "don't block"
    void check();
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId]);

  // Capture phase, so this runs before Next's <Link> and can hold the navigation.
  useEffect(() => {
    if (!due || open) return;
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !PAPERS_PATH.test(url.pathname)) return;
      e.preventDefault();
      setTarget(url.pathname + url.search + url.hash);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [due, open]);

  const done = useCallback(
    (body: SurveySubmission) => {
      answered.current = true;
      setDueFor(null);
      const to = target;
      setTarget(null);
      void submitSurvey(KEY, { ...body, platform: "web" }).catch(() => {
        answered.current = false; // not saved: it can come back on a later visit
      });
      // Let the sheet start sliding away before the page changes underneath it.
      if (to) window.setTimeout(() => router.push(to), 220);
    },
    [router, target],
  );

  // Keyed by user, so a different account never inherits half-filled answers.
  return <SurveyDialog key={userId ?? "signed-out"} open={open} onDone={done} />;
}

// ---------------------------------------------------------------------------

type Step = (typeof OPPORTUNITIES_V1.steps)[number];
type Path = "yes" | "no" | null;

function stepsFor(path: Path): Step[] {
  if (path === "yes") return ["intro", "cv", "q1", "y1", "y2", "y3", "thanks"];
  if (path === "no") return ["intro", "cv", "q1", "n1", "n2", "thanks"];
  return ["intro", "cv", "q1"];
}

const entries = <T extends Record<string, string>>(o: T) => Object.entries(o) as [keyof T & string, string][];
const KINDS = entries(OPPORTUNITIES_V1.kinds);
const REASONS = entries(OPPORTUNITIES_V1.reasons);
const NOTIFY: { key: keyof typeof OPPORTUNITIES_V1.notify; sub: string; icon: LucideIcon }[] = [
  { key: "instant", sub: "A notification when one is posted", icon: Bell },
  { key: "weekly", sub: "One summary every Monday", icon: CalendarDays },
  { key: "deadline", sub: "Only when time is running out", icon: Clock },
  { key: "none", sub: "No notifications", icon: MinusCircle },
];

function SurveyDialog({ open, onDone }: { open: boolean; onDone: (body: SurveySubmission) => void }) {
  const [path, setPath] = useState<Path>(null);
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [kinds, setKinds] = useState<string[]>([]);
  const [reasons, setReasons] = useState<string[]>([]);
  const [notify, setNotify] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const shownAt = useRef(0);

  useEffect(() => {
    if (open) shownAt.current = Date.now();
  }, [open]);

  const steps = stepsFor(path);
  const step = steps[index] ?? "intro";

  // The panel's height follows its content, so it grows and shrinks between steps.
  // (A callback ref: the dialog mounts its content in a portal, after this component.)
  const [height, setHeight] = useState<number | undefined>(undefined);
  const observer = useRef<ResizeObserver | null>(null);
  const inner = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el) return;
    setHeight(el.offsetHeight);
    observer.current = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.current.observe(el);
  }, []);

  const go = (to: number, d: 1 | -1, nextPath?: Path) => {
    setDir(d);
    if (nextPath !== undefined) setPath(nextPath);
    setIndex(to);
  };
  const next = () => go(index + 1, 1);
  const canGoBack = index > 0 && step !== "thanks";
  const back = () => {
    if (!canGoBack) return;
    go(index - 1, -1, steps[index - 1] === "q1" ? null : undefined);
  };
  const answer = (yes: boolean) => go(3, 1, yes ? "yes" : "no");

  const finish = () =>
    onDone({
      status: "completed",
      interested: path === null ? null : path === "yes",
      answers: path === "yes" ? { kinds, ...(notify ? { notify } : {}) } : path === "no" ? { reasons } : {},
      comment: comment.trim() || null,
      durationMs: Date.now() - shownAt.current,
    });

  const toggle = (list: string[], set: (v: string[]) => void, key: string) =>
    set(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

  const progressTotal = path ? steps.length - 2 : 5;
  const progressDone = Math.max(0, Math.min(index, progressTotal));

  return (
    // Can't be dismissed (Escape / outside click do nothing): it holds the way to /papers.
    <Dialog open={open} onClose={() => undefined} className="oss relative z-[60]">
      <DialogBackdrop transition className="oss-backdrop" />
      <div className="oss-wrap">
        <DialogPanel transition className="oss-panel" style={{ height }}>
          <div ref={inner} className="oss-inner">
            <div className="oss-grabber" aria-hidden="true" />
            <div className="oss-top">
              <button
                type="button"
                onClick={back}
                aria-label="Back"
                data-hidden={canGoBack ? undefined : ""}
                tabIndex={canGoBack ? 0 : -1}
                className="oss-circle oss-press"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <div
                className="oss-segments"
                role="progressbar"
                aria-label="Survey progress"
                aria-valuemin={0}
                aria-valuemax={progressTotal}
                aria-valuenow={progressDone}
              >
                {Array.from({ length: progressTotal }, (_, i) => (
                  <div key={i} className="oss-seg">
                    <span style={{ width: i < progressDone ? "100%" : "0%" }} />
                  </div>
                ))}
              </div>
              <span className="oss-circle" data-hidden="" aria-hidden="true" />
            </div>

            <div key={step} className="oss-step" data-dir={dir}>
              {step === "intro" && (
                <>
                  <InboxToApp />
                  <DialogTitle className="oss-title">Internships and jobs, all in one place</DialogTitle>
                  <p className="oss-body">
                    Your school emails students about internships, jobs and competitions, and they&apos;re easy to
                    miss. We&apos;re thinking of showing them here in MyExamHub. What do you think?
                  </p>
                  <button type="button" className="oss-primary oss-press" onClick={next} autoFocus>
                    Tell us
                  </button>
                </>
              )}

              {step === "cv" && (
                <>
                  <CvTailor />
                  <p className="oss-eyebrow">Also on the way</p>
                  <DialogTitle className="oss-title">A CV that gets you noticed</DialogTitle>
                  <p className="oss-body">
                    Pick a template and our AI helps you write the rest. Found an internship you like? One tap and
                    your CV is tailored to it.
                  </p>
                  <button type="button" className="oss-primary oss-press" onClick={next} autoFocus>
                    Sounds good
                  </button>
                </>
              )}

              {step === "q1" && <QuestionStep onAnswer={answer} />}

              {(step === "y1" || step === "n1") && (
                <>
                  <DialogTitle className="oss-title">
                    {step === "y1" ? "What would you want to see?" : "Fair enough. What’s holding you back?"}
                  </DialogTitle>
                  <p className="oss-body">Pick any that fit.</p>
                  <div className="oss-group" role="group">
                    {(step === "y1" ? KINDS : REASONS).map(([key, label]) => {
                      const list = step === "y1" ? kinds : reasons;
                      const on = list.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          role="checkbox"
                          aria-checked={on}
                          className="oss-row"
                          onClick={() => toggle(list, step === "y1" ? setKinds : setReasons, key)}
                        >
                          {label}
                          <span className="oss-check" data-on={on ? "" : undefined} aria-hidden="true">
                            {on && <Check className="h-4 w-4" strokeWidth={3.2} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="oss-primary oss-press"
                    onClick={next}
                    disabled={(step === "y1" ? kinds : reasons).length === 0}
                  >
                    Continue
                  </button>
                </>
              )}

              {step === "y2" && (
                <>
                  <DialogTitle className="oss-title">How should we tell you about new ones?</DialogTitle>
                  <div role="radiogroup" className="mt-1 flex flex-col gap-2.5">
                    {NOTIFY.map(({ key, sub, icon: Icon }) => {
                      const on = notify === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          data-on={on ? "" : undefined}
                          className="oss-option oss-press"
                          onClick={() => {
                            setNotify(key);
                            window.setTimeout(() => go(index + 1, 1), 280);
                          }}
                        >
                          <span className="oss-option-icon" aria-hidden="true">
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className="flex flex-col gap-0.5">
                            <span className="text-[17px] font-semibold">{OPPORTUNITIES_V1.notify[key]}</span>
                            <span className="text-[15px] text-[var(--oss-secondary)]">{sub}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {(step === "y3" || step === "n2") && (
                <>
                  <DialogTitle className="oss-title">
                    {step === "y3" ? "Anything that would make it more useful?" : "What would make it worth it for you?"}
                  </DialogTitle>
                  <label htmlFor="oss-comment" className="oss-body">
                    Optional. One line is plenty.
                  </label>
                  <textarea
                    id="oss-comment"
                    className="oss-input"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    maxLength={500}
                    placeholder={step === "y3" ? "e.g. Filter by my department" : "e.g. Only show things for my course"}
                  />
                  <button type="button" className="oss-primary oss-press" onClick={next}>
                    {comment.trim() ? "Send" : "Nothing to add"}
                  </button>
                </>
              )}

              {step === "thanks" && (
                <div className="oss-thanks" aria-live="polite">
                  <span className="oss-done" aria-hidden="true">
                    <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  <DialogTitle className="oss-title">You&apos;re in the loop</DialogTitle>
                  <p className="oss-body">
                    {path === "no"
                      ? "Thanks for being straight with us. It stops us building things nobody wants."
                      : "We’ll tell you the moment opportunities go live."}
                  </p>
                  <button type="button" className="oss-primary oss-press" onClick={finish} autoFocus>
                    Continue to papers
                  </button>
                </div>
              )}
            </div>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// The main question: a card you can drag (right = yes, left = not really), plus tiles.

const COMMIT = 110;

function QuestionStep({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; id: number } | null>(null);
  const history = useRef<[number, number][]>([]);
  const answered = useRef(false);

  const commit = (yes: boolean, fly: number) => {
    if (answered.current) return;
    answered.current = true;
    setDx(fly);
    window.setTimeout(() => onAnswer(yes), 200);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || answered.current) return;
    start.current = { x: e.clientX - dx, id: e.pointerId };
    history.current = [[e.clientX, e.timeStamp]];
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const next = e.clientX - s.x;
    if (!dragging) {
      if (Math.abs(next) < 8) return; // small threshold before committing to a drag
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    history.current.push([e.clientX, e.timeStamp]);
    if (history.current.length > 5) history.current.shift();
    setDx(next);
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    start.current = null;
    if (!s || !dragging) return;
    setDragging(false);
    const h = history.current;
    const [x0, t0] = h[0];
    const [x1, t1] = h[h.length - 1] ?? [e.clientX, e.timeStamp];
    const v = t1 > t0 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0; // px/s
    // Where the flick is heading, not just where the pointer let go.
    const projected = dx + ((v / 1000) * 0.99) / (1 - 0.99);
    if (projected > COMMIT) commit(true, 640);
    else if (projected < -COMMIT) commit(false, -640);
    else setDx(0);
  };

  const yesLean = Math.max(-1, Math.min(1, dx / 120));

  return (
    <>
      <div
        className="oss-card"
        data-dragging={dragging ? "" : undefined}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        style={{
          transform: `translateX(${dx}px) rotate(${dx / 22}deg)`,
          transition: dragging ? "none" : "transform 520ms var(--oss-bounce)",
        }}
      >
        <span className="oss-stamp left-4 -rotate-[10deg] text-[#1F9D49]" style={{ opacity: clamp01((dx - 10) / 70) }} aria-hidden="true">
          YES
        </span>
        <span className="oss-stamp right-4 rotate-[10deg] text-[#C2410C]" style={{ opacity: clamp01((-dx - 10) / 70) }} aria-hidden="true">
          NOT REALLY
        </span>
        <DialogTitle className="oss-title">Would you like to see these opportunities in MyExamHub?</DialogTitle>
        <p className="oss-body">Be honest. &ldquo;No&rdquo; is just as useful.</p>
        <p className="oss-hint">
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          Drag the card, or pick an answer
        </p>
      </div>
      <div className="oss-tiles">
        <AnswerTile yes lean={yesLean} onPress={() => commit(true, 18)} />
        <AnswerTile yes={false} lean={-yesLean} onPress={() => commit(false, -18)} />
      </div>
    </>
  );
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

/** Grows as the card is dragged toward its side; fades a little when dragged away. */
function AnswerTile({ yes, lean, onPress }: { yes: boolean; lean: number; onPress: () => void }) {
  const Icon = yes ? Check : X;
  return (
    <button
      type="button"
      onClick={onPress}
      className="oss-tile oss-press"
      style={{
        background: yes ? "var(--oss-tint)" : "var(--oss-fill)",
        color: yes ? "#ffffff" : "var(--oss-label)",
        scale: String(1 + lean * 0.05),
        opacity: 1 + Math.min(lean, 0) * 0.5,
        transition: "scale 300ms var(--oss-bounce), opacity 200ms ease",
      }}
    >
      <Icon className="h-8 w-8" strokeWidth={2.4} aria-hidden="true" />
      {yes ? "Yes, bring them in" : "Not for me"}
    </button>
  );
}

/**
 * CV slide picture, on a loop: a job post flies into a CV, the AI sweeps over it,
 * the lines that matter light up and a "Tailored" badge pops on.
 */
function CvTailor() {
  const widths = [118, 96, 110, 84, 102];
  return (
    <div className="oss-cv" aria-hidden="true">
      <div className="oss-cv-doc">
        <div className="flex items-center gap-2 pb-1.5">
          <span className="oss-cv-avatar" />
          <span className="flex flex-col gap-1">
            <span className="oss-cv-line" style={{ width: 64, height: 7, background: "var(--oss-secondary)" }} />
            <span className="oss-cv-line" style={{ width: 44 }} />
          </span>
        </div>
        {widths.map((w, i) => (
          <span key={w} className="oss-cv-line" style={{ width: w }}>
            {(i === 0 || i === 2) && <span className="oss-cv-lit" />}
          </span>
        ))}
        <span className="oss-cv-sweep" />
        <span className="oss-cv-badge">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Tailored
        </span>
      </div>
      <span className="oss-cv-job">
        <Briefcase className="h-3.5 w-3.5 text-[var(--oss-tint)]" />
        Marketing intern
      </span>
      <span className="oss-cv-ai">
        <Sparkles className="h-[22px] w-[22px]" />
      </span>
    </div>
  );
}

/** Envelopes leave an inbox and land in the MyExamHub icon, on a loop. */
function InboxToApp() {
  return (
    <div className="oss-art" aria-hidden="true">
      <span className="oss-art-inbox">
        <Inbox className="h-7 w-7" />
      </span>
      {["#F59E0B", "#10B981", "#8B5CF6"].map((c, i) => (
        <span key={c} className="oss-env" style={{ background: c, animationDelay: `${i * 0.9}s` }}>
          <Mail className="h-[18px] w-[18px]" />
        </span>
      ))}
      <span className="oss-art-app">
        <FileText className="h-8 w-8" />
      </span>
    </div>
  );
}
