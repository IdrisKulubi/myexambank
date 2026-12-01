"use client";

import { useEffect, useRef, useState } from "react";
import BrandMark from "../common/BrandMark";
import s from "./FooterHeroGraphic.module.css";

/**
 * Closing CTA graphic: a revision plan that ticks off papers one by one while the ring fills.
 * Decorative (aria-hidden + one-line label). Static "done" state under prefers-reduced-motion.
 */

const W = 560;
const H = 456;
const RING = 2 * Math.PI * 30;

const PLAN = [
  { c: "BBT 3101", t: "Intro to Programming", k: "End of Sem" },
  { c: "ICS 2201", t: "Data Structures", k: "CAT 1" },
  { c: "ACF 1101", t: "Financial Accounting", k: "CAT 2" },
  { c: "MAT 1101", t: "Calculus I", k: "End of Sem" },
];

const cx = (...a: (string | false | undefined)[]) => a.filter(Boolean).join(" ");

export default function FooterHeroGraphic() {
  const wrap = useRef<HTMLDivElement>(null);
  const visible = useRef(true);
  const [scale, setScale] = useState(1);
  const [step, setStep] = useState(0); // 0..4 papers revised

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting));
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = setTimeout(() => setStep(PLAN.length), 0);
      return () => clearTimeout(id);
    }
    const wait = async (ms: number) => {
      await new Promise((r) => setTimeout(r, ms));
      while (alive && !visible.current) await new Promise((r) => setTimeout(r, 300));
      if (!alive) throw new Error("stop");
    };
    (async () => {
      try {
        for (;;) {
          setStep(0);
          await wait(1200);
          for (let i = 1; i <= PLAN.length; i++) {
            setStep(i);
            await wait(1100);
          }
          await wait(2600);
        }
      } catch {
        /* unmounted */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const done = step === PLAN.length;
  const pct = Math.round((step / PLAN.length) * 100);

  return (
    <div
      ref={wrap}
      className={s.root}
      style={{ height: H * scale }}
      role="img"
      aria-label="A revision plan ticking off past papers one by one until every paper is revised"
    >
      <div className={s.box} style={{ transform: `scale(${scale})` }} aria-hidden>
        <div className={s.halo} />

        <div className={cx(s.back, s.b1)}>
          <div className={cx(s.ln, s.lnH)} />
          <div className={s.ln} />
          <div className={cx(s.ln, s.hl)} style={{ width: "70%" }} />
          <div className={s.ln} style={{ width: "85%" }} />
          <div className={s.ln} style={{ width: "55%" }} />
        </div>
        <div className={cx(s.back, s.b2)}>
          <div className={cx(s.ln, s.lnH)} />
          <div className={s.ln} />
          <div className={s.ln} style={{ width: "80%" }} />
          <div className={cx(s.ln, s.hl)} style={{ width: "50%" }} />
          <div className={s.ln} style={{ width: "90%" }} />
        </div>

        <div className={s.card}>
          <div className={s.head}>
            <div>
              <div className={s.eyebrow}>THIS SEMESTER</div>
              <div className={s.title}>Revision plan</div>
              <div className={cx(s.sub, done && s.subDone)}>
                {done ? "Every paper revised" : `${step} of ${PLAN.length} papers revised`}
              </div>
            </div>
            <div className={s.ringWrap}>
              <svg width="72" height="72" viewBox="0 0 72 72">
                <circle className={s.ringTrack} cx="36" cy="36" r="30" fill="none" strokeWidth="7" />
                <circle
                  className={cx(s.ringBar, done && s.ringDone)}
                  cx="36"
                  cy="36"
                  r="30"
                  fill="none"
                  strokeWidth="7"
                  strokeDasharray={RING}
                  strokeDashoffset={RING * (1 - step / PLAN.length)}
                />
              </svg>
              <div className={s.pct}>{pct}%</div>
            </div>
          </div>

          {PLAN.map((p, i) => {
            const on = i < step;
            const active = i === step;
            return (
              <div key={p.c} className={cx(s.row, active && s.rowActive, on && s.rowDone)}>
                <div className={cx(s.check, on && s.checkOn)}>
                  <svg viewBox="0 0 16 16">
                    <path d="M3 8.5l3.2 3L13 4.5" />
                  </svg>
                </div>
                <div className={s.meta}>
                  <b>{p.c}</b>
                  <span>{p.t}</span>
                </div>
                <span className={s.badge}>{p.k}</span>
              </div>
            );
          })}
        </div>

        <BrandMark className={s.mark} />
        <div className={s.chip}>
          <i />
          PDF ready · 0.4s
        </div>
      </div>
    </div>
  );
}
