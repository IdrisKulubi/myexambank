"use client";

import { useEffect, useRef, useState } from "react";
import s from "./HeroGraphic.module.css";

/**
 * Hero graphic: a paper stack fans out and the lens finds a paper while the phone
 * types the same course code, opens the PDF and confirms. Decorative, so it is aria-hidden
 * (the hero copy carries the message). Respects prefers-reduced-motion (static end state).
 */

const QUERY = "BBT 3101";
const DESIGN_W = 740;
const DESIGN_H = 700;
const PICK = 4;

const PAPERS = [
  ["ACF 1101", "Financial Accounting", "2022 · End of Sem"],
  ["ICS 2201", "Data Structures", "2022 · CAT 2"],
  ["BBT 3204", "Databases", "2023 · End of Sem"],
  ["MAT 1101", "Calculus I", "2023 · CAT 1"],
  ["BBT 3101", "Intro to Programming", "2024 · End of Sem"],
  ["ECO 1102", "Microeconomics", "2024 · CAT 2"],
  ["STA 2101", "Statistics", "2024 · End of Sem"],
];

const ROWS = [
  { c: "BBT 3101", t: "Intro to Programming", m: "2024 · End of Sem" },
  { c: "ICS 2201", t: "Data Structures", m: "2023 · CAT 1" },
  { c: "BBT 3101", t: "Intro to Programming", m: "2023 · CAT 2" },
  { c: "ACF 1101", t: "Financial Accounting", m: "2024 · End of Sem" },
  { c: "BBT 3204", t: "Databases", m: "2022 · End of Sem" },
  { c: "BBT 3101", t: "Intro to Programming", m: "2022 · CAT 1" },
];

type LensPos = "" | "p1" | "p2" | "p3";

const cx = (...a: (string | false | undefined)[]) => a.filter(Boolean).join(" ");

export default function HeroGraphic() {
  const wrap = useRef<HTMLDivElement>(null);
  const rig = useRef<HTMLDivElement>(null);
  const visible = useRef(true);
  const [scale, setScale] = useState(0.77);

  const [typed, setTyped] = useState("");
  const [spread, setSpread] = useState(false);
  const [lensOn, setLensOn] = useState(false);
  const [lensPos, setLensPos] = useState<LensPos>("");
  const [lift, setLift] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [pdf, setPdf] = useState(false);
  const [toast, setToast] = useState(false);

  // Fit the fixed design box to whatever column the hero gives us.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / DESIGN_W));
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

  // The timeline. Cancels cleanly on unmount; pauses while scrolled out of view.
  useEffect(() => {
    let alive = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      const id = setTimeout(() => {
        setTyped(QUERY);
        setSpread(true);
        setLensOn(true);
        setLensPos("p3");
        setLift(true);
        setPdf(true);
        setToast(true);
      }, 0);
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
          setTyped("");
          await wait(900);
          setSpread(true);
          setLensOn(true);
          await wait(500);
          setLensPos("p1");
          await wait(300);
          for (let i = 1; i <= QUERY.length; i++) {
            setTyped(QUERY.slice(0, i));
            if (i === 4) setLensPos("p2");
            await wait(130);
          }
          setLensPos("p3");
          await wait(1100);
          setLift(true);
          await wait(700);
          setPressed(true);
          await wait(180);
          setPdf(true);
          await wait(450);
          setToast(true);
          await wait(3400);
          setPressed(false);
          setToast(false);
          setPdf(false);
          setLift(false);
          setLensOn(false);
          setLensPos("");
          setSpread(false);
          await wait(900);
          for (let i = QUERY.length - 1; i >= 0; i--) {
            setTyped(QUERY.slice(0, i));
            await wait(45);
          }
        }
      } catch {
        /* unmounted */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Pointer parallax, eased so it never snaps.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let tx = 0,
      ty = 0,
      px = 0,
      py = 0,
      t = 0,
      raf = 0;
    const move = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth - 0.5) * 2;
      ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", move);
    const tick = () => {
      t += 0.01;
      px += (ty * -7 - px) * 0.07;
      py += (tx * 12 + Math.sin(t) * 1.6 - py) * 0.07;
      if (rig.current) rig.current.style.transform = `rotateX(${px}deg) rotateY(${py}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(raf);
    };
  }, []);

  const firstMatch = ROWS.findIndex((r) => r.c.toLowerCase().startsWith(typed.toLowerCase()));

  return (
    <div
      ref={wrap}
      className={s.root}
      style={{ height: DESIGN_H * scale }}
      role="img"
      aria-label="A phone searching for the exam paper BBT 3101 and opening its PDF, while a magnifying glass finds it in a stack of past papers"
    >
      <div className={s.box} style={{ transform: `scale(${scale})` }} aria-hidden>
        <div className={s.rig} ref={rig}>
          <div className={s.glow} />

          <div className={s.stackG}>
            <div className={cx(s.tilt, spread && s.spread)}>
              {PAPERS.map((p, i) => {
                const picked = i === PICK;
                return (
                  <div
                    key={p[0]}
                    className={cx(s.sheet, picked && s.pick, picked && lift && s.lift)}
                    style={{ "--i": i } as React.CSSProperties}
                  >
                    <small>STRATHMORE UNIVERSITY</small>
                    <strong>{p[0]}</strong>
                    <em>
                      {p[1]} · {p[2]}
                    </em>
                    <div className={cx(s.ln, s.lnH)} />
                    <div className={s.ln} />
                    <div className={s.ln} style={{ width: "90%" }} />
                    <div className={cx(s.ln, picked && s.hl)} style={{ width: "70%" }} />
                    <div className={s.ln} style={{ width: "82%" }} />
                    <div className={s.qs}>
                      <div className={s.ln} style={{ width: "94%" }} />
                      <div className={s.ln} style={{ width: "60%" }} />
                      <div className={cx(s.ln, picked && s.hl)} style={{ width: "40%" }} />
                    </div>
                    <span className={s.stamp}>FOUND</span>
                  </div>
                );
              })}
              <div className={cx(s.lensWrap, lensOn && s.lensOn, lensPos && s[lensPos])}>
                <div className={s.lens} />
              </div>
            </div>
          </div>

          <div className={s.phoneG}>
            <div className={s.phone}>
              <div className={s.screen}>
                <div className={s.island} />
                <div className={s.status}>
                  <span>9:41</span>
                  <span>●●● ▮</span>
                </div>
                <div className={s.title}>Papers</div>
                <div className={s.search}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6b7c8d" strokeWidth="2.4" strokeLinecap="round">
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  {typed ? <span>{typed}</span> : <span className={s.ph}>Course code or name</span>}
                  <span className={s.caret} />
                </div>
                <div className={s.list}>
                  {ROWS.map((r, i) => (
                    <div
                      key={i}
                      className={cx(
                        s.row,
                        !r.c.toLowerCase().startsWith(typed.toLowerCase()) && s.hide,
                        pressed && i === firstMatch && s.pressed,
                      )}
                    >
                      <div className={s.ico} />
                      <div className={s.meta}>
                        <b>
                          {r.c} · {r.t}
                        </b>
                        <span>{r.m}</span>
                      </div>
                      <span className={s.badge}>PDF</span>
                    </div>
                  ))}
                </div>
                <div className={cx(s.pdf, pdf && s.pdfOpen)}>
                  <div className={s.grab} />
                  <h4>BBT 3101 · END OF SEMESTER</h4>
                  <h3>Intro to Programming, 2024</h3>
                  <div className={s.page}>
                    <div className={cx(s.ln, s.lnH)} style={{ width: "70%" }} />
                    <div className={s.ln} />
                    <div className={s.ln} style={{ width: "88%" }} />
                    <div className={cx(s.ln, s.y)} style={{ width: "72%" }} />
                    <div className={s.ln} style={{ width: "94%" }} />
                    <div className={s.ln} style={{ width: "60%" }} />
                    <div className={cx(s.ln, s.y)} style={{ width: "52%" }} />
                    <div className={s.ln} style={{ width: "90%" }} />
                  </div>
                  <div className={s.dl}>Open PDF</div>
                </div>
              </div>
            </div>

            <div className={s.chipPos} style={{ right: -70, top: 60, transform: "translateZ(60px)" }}>
              <div className={s.chip}>
                <i style={{ background: "#f59e0b" }} />
                CAT 2 · 2023
              </div>
            </div>
            <div className={s.chipPos} style={{ right: -60, top: 360, transform: "translateZ(90px)" }}>
              <div className={s.chip} style={{ animationDelay: "-2.5s" }}>
                <i style={{ background: "#8b5cf6" }} />
                ICS 2201
              </div>
            </div>
            <div className={s.chipPos} style={{ left: 30, bottom: -34, transform: "translateZ(110px)" }}>
              <div className={cx(s.chip, s.toast, toast && s.toastShow)}>
                <span className={s.ok}>✓</span>PDF ready · 0.4s
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
