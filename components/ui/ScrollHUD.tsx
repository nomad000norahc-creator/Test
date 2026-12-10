"use client";
/**
 * Scroll HUD — a quiet print-progress readout that appears while scrolling
 * and fades out ~1.4 s after the page comes to rest:
 *   LAYER 142 / 600 · Z 28.4mm · PLA · ETA 00:41
 * Updated imperatively each frame (no React renders). The bar is draggable to
 * scrub the job. In FA mode the panel mirrors to the bottom-left.
 */
import { useEffect, useRef } from "react";
import { machine, scrollState, useMachine } from "@/lib/store";
import { lenisInstance } from "@/components/providers/AppShell";
import { T } from "@/content/site";

const TOTAL_LAYERS = 600;
const LAYER_H = 0.2;
const JOB_SECONDS = 54;

const pad = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, "0");

export function ScrollHUD() {
  const layerRef = useRef<HTMLSpanElement>(null);
  const zRef = useRef<HTMLSpanElement>(null);
  const etaRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const dragRef = useRef(false);
  const complete = useMachine((s) => s.complete);
  const material = useMachine((s) => s.hudMaterial);
  const lang = useMachine((s) => s.lang);
  const booted = useMachine((s) => s.booted);

  useEffect(() => {
    let raf = 0;
    let shown = -1;
    let lastMove = -1e9;
    let active = false;
    const loop = () => {
      const p = scrollState.progress;
      const now = performance.now();
      if (Math.abs(scrollState.velocity) > 0.5) lastMove = now;
      const want = now - lastMove < 1400 || machine.get().complete || dragRef.current;
      if (want !== active && rootRef.current) {
        active = want;
        rootRef.current.classList.toggle("is-active", want);
      }
      const layer = Math.round(p * TOTAL_LAYERS);
      if (layer !== shown) {
        shown = layer;
        if (layerRef.current) layerRef.current.textContent = String(layer).padStart(3, "0");
        if (zRef.current) zRef.current.textContent = (layer * LAYER_H).toFixed(1);
        const eta = (1 - p) * JOB_SECONDS;
        if (etaRef.current) etaRef.current.textContent = `${pad(eta / 60)}:${pad(eta % 60)}`;
        if (fillRef.current) fillRef.current.style.transform = `scaleX(${p})`;
        if (headRef.current) headRef.current.style.setProperty("--x", String(p));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // drag the bar to scrub the print
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    let dragging = false;
    const seek = (clientX: number) => {
      const r = bar.getBoundingClientRect();
      let f = (clientX - r.left) / r.width;
      if (document.documentElement.dir === "rtl") f = 1 - f;
      f = Math.min(1, Math.max(0, f));
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (lenisInstance) lenisInstance.scrollTo(f * max, { immediate: dragging });
      else window.scrollTo({ top: f * max });
    };
    const down = (e: PointerEvent) => { dragging = dragRef.current = true; bar.setPointerCapture(e.pointerId); seek(e.clientX); };
    const move = (e: PointerEvent) => dragging && seek(e.clientX);
    const up = () => { dragging = dragRef.current = false; };
    bar.addEventListener("pointerdown", down);
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
    bar.addEventListener("pointercancel", up);
    return () => {
      bar.removeEventListener("pointerdown", down);
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", up);
      bar.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <aside
      ref={rootRef}
      onPointerEnter={() => rootRef.current?.classList.add("is-hover")}
      onPointerLeave={() => rootRef.current?.classList.remove("is-hover")}
      className={`hud ${complete ? "is-complete" : ""} ${booted ? "is-on" : ""}`}
      aria-label="Print progress"
      dir="ltr"
      data-lang={lang}
    >
      <div className="hud__row mono" aria-hidden={complete}>
        {complete ? (
          <span className="hud__complete">{T[lang].complete}</span>
        ) : (
          <>
            <span>LAYER <b ref={layerRef}>000</b> / {TOTAL_LAYERS}</span>
            <i>·</i>
            <span>Z <b ref={zRef}>0.0</b>mm</span>
            <i>·</i>
            <span className="hud__mat">{material}</span>
            <i>·</i>
            <span>ETA <b ref={etaRef}>00:54</b></span>
          </>
        )}
      </div>
      <div ref={barRef} className="hud__bar" aria-hidden="true" title="Drag to scrub the print">
        <div ref={fillRef} className="hud__fill" />
        <div ref={headRef} className="hud__head">
          <svg viewBox="0 0 20 22" width="14" height="16" aria-hidden="true">
            <rect x="3" y="0" width="14" height="8" rx="1" fill="#8d9096" />
            <rect x="6" y="8" width="8" height="5" fill="#c9a04a" />
            <path d="M7 13h6l-2 6h-2z" fill="currentColor" />
          </svg>
        </div>
      </div>
      {/* live region announces completion for screen readers */}
      <span className="sr-only" role="status" aria-live="polite">{complete ? "Print complete, 100 percent" : ""}</span>
    </aside>
  );
}

/** Imperative helper for other modules (e.g. materials section) */
export const setHudMaterial = (name: string) => machine.set({ hudMaterial: name });
