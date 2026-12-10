"use client";
/**
 * 0 · LOADER — "Bed leveling"
 * A probe taps a 3×3 mesh (ripple + Z readout per point), then the nozzle heats
 * 25 °C → 215 °C and the print starts. ≤ 2.5 s total, skippable by click / key.
 * Shown once per browser session: returning visitors go straight to the page.
 */
import { useEffect, useRef, useState } from "react";
import { machine, useMachine } from "@/lib/store";
import { machineAudio } from "@/lib/audio";
import { T } from "@/content/site";

const TAP_MS = 140; // 9 taps ≈ 1.26 s
const HEAT_MS = 820;
const EXIT_MS = 380;

export function Loader() {
  const booted = useMachine((s) => s.booted);
  const reduced = useMachine((s) => s.reducedMotion);
  const lang = useMachine((s) => s.lang);
  const [taps, setTaps] = useState(0);
  const [temp, setTemp] = useState(25);
  const [exiting, setExiting] = useState(false);
  const [gone, setGone] = useState(false);
  const readings = useRef(
    Array.from({ length: 9 }, () => {
      const v = (Math.random() * 0.04 - 0.02);
      return `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(3)}`;
    }),
  );

  const finish = () => {
    if (machine.get().booted) return;
    setExiting(true);
    machine.set({ booted: true });
    window.setTimeout(() => setGone(true), EXIT_MS);
  };

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("leveled") === "1"; sessionStorage.setItem("leveled", "1"); } catch { /* private mode */ }
    if (reduced || seen) { machine.set({ booted: true }); setGone(true); return; }
    window.scrollTo(0, 0);
    let raf = 0;
    const t0 = performance.now();
    let lastTap = 0;
    const loop = (now: number) => {
      const t = now - t0;
      const tapN = Math.min(9, Math.floor(t / TAP_MS) + 1);
      if (tapN !== lastTap) { lastTap = tapN; setTaps(tapN); machineAudio.tick(1); }
      const heatT = (t - 9 * TAP_MS) / HEAT_MS;
      if (heatT > 0) {
        const k = Math.min(1, heatT);
        setTemp(Math.round(25 + (215 - 25) * (1 - Math.pow(1 - k, 2.2))));
      }
      if (heatT >= 1.12) { finish(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    // any intent — click, wheel, swipe, a key (except Tab / modifiers) — skips leveling
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && ["Tab", "Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      finish();
    };
    const evs = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    evs.forEach((ev) => window.addEventListener(ev, skip, { passive: true }));
    return () => {
      cancelAnimationFrame(raf);
      evs.forEach((ev) => window.removeEventListener(ev, skip));
    };
  }, [reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  if (gone || (booted && !exiting)) return null;
  const t = T[lang];
  const heat = (temp - 25) / 190;
  const active = Math.max(0, taps - 1);
  const col = active % 3, row = Math.floor(active / 3);
  // serpentine probing path, like a real mesh-bed-leveling routine
  const sc = row % 2 ? 2 - col : col;

  return (
    <div
      className={`loader ${exiting ? "is-exiting" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={t.loaderTitle}
      style={{ ["--heat" as string]: heat }}
    >
      <div className="loader__stage">
        <div className="loader__grid">
          {Array.from({ length: 9 }, (_, i) => {
            const r = Math.floor(i / 3), c = i % 3;
            const order = r * 3 + (r % 2 ? 2 - c : c);
            const done = order < taps;
            return (
              <div key={i} className={`loader__pt ${done ? "is-done" : ""}`}>
                <span className="loader__dot" />
                {done && <span className="loader__ripple" />}
                <span className="loader__z mono">{done ? `Z: ${readings.current[order]}` : ""}</span>
              </div>
            );
          })}
          {taps < 10 && heat <= 0 && (
            <div
              className="loader__probe"
              style={{ transform: `translate(calc(${sc} * var(--cell)), calc(${row} * var(--cell)))` }}
              key={taps}
            >
              <span />
            </div>
          )}
        </div>
        <div className="loader__heat">
          <svg viewBox="0 0 40 60" width="34" height="52" aria-hidden="true">
            <rect x="8" y="0" width="24" height="18" rx="2" fill="#2b2d31" />
            <rect x="4" y="22" width="32" height="16" rx="2" fill="#8d9096" />
            <rect x="13" y="38" width="14" height="7" fill="#c9a04a" />
            <path d="M14 45h12l-4 11h-4z" fill="#d9a35c" />
            <circle cx="20" cy="57" r="3" fill="#FF5A1F" style={{ opacity: 0.2 + heat * 0.8 }} />
          </svg>
          <div className="mono loader__temp">
            <span>{heat > 0 ? t.heating : t.loaderTitle}</span>
            <b>{temp}°C</b>
            <em>/ 215°C</em>
          </div>
          <div className="loader__bar"><i style={{ transform: `scaleX(${heat})` }} /></div>
        </div>
      </div>
      <p className="loader__skip mono">{t.loaderSkip}</p>
    </div>
  );
}
