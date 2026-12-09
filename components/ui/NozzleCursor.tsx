"use client";
/**
 * The cursor is a hot nozzle.
 *  - leaves a thin filament trail: orange → grey → dissolves after 1.5 s
 *  - over clickable elements it "retracts" (springy scale-down) and the trail stops
 *  - click = a tiny blob of extrusion
 * Disabled on touch devices and for prefers-reduced-motion (native cursor kept).
 */
import { useEffect, useRef } from "react";
import { useMachine } from "@/lib/store";

const LIFE = 1.5; // seconds
const INTERACTIVE = "a, button, input, textarea, select, label, summary, [role='button'], [data-cursor='hover']";

interface P { x: number; y: number; t: number; }

export function NozzleCursor() {
  const coarse = useMachine((s) => s.coarsePointer);
  const reduced = useMachine((s) => s.reducedMotion);
  const enabled = !coarse && !reduced;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nozzleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add("has-nozzle");
    const cv = canvasRef.current!;
    const ctx = cv.getContext("2d")!;
    const noz = nozzleRef.current!;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = innerWidth * dpr;
      cv.height = innerHeight * dpr;
    };
    resize();
    window.addEventListener("resize", resize);

    const trail: P[] = [];
    const blobs: P[] = [];
    let retracted = false;
    let visible = false;
    let x = -100, y = -100;

    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      x = e.clientX; y = e.clientY;
      if (!visible) { visible = true; noz.classList.add("is-visible"); }
      noz.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      const target = e.target as Element | null;
      const hit = !!target?.closest?.(INTERACTIVE);
      if (hit !== retracted) {
        retracted = hit;
        noz.classList.toggle("is-retracted", hit);
        if (hit) trail.length = 0; // filament snaps back into the nozzle
      }
      if (!retracted) trail.push({ x, y, t: performance.now() / 1000 });
    };
    const down = () => {
      blobs.push({ x, y, t: performance.now() / 1000 });
      noz.classList.add("is-pressed");
    };
    const up = () => noz.classList.remove("is-pressed");
    const leave = () => { visible = false; noz.classList.remove("is-visible"); };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    document.addEventListener("pointerleave", leave);

    // orange (#FF5A1F) → bone-grey (#8a867f) as it cools
    const colorAt = (age: number) => {
      const k = Math.min(1, age / 0.6);
      const r = Math.round(255 + (138 - 255) * k);
      const g = Math.round(90 + (134 - 90) * k);
      const b = Math.round(31 + (127 - 31) * k);
      const a = 1 - Math.max(0, (age - 0.6) / (LIFE - 0.6));
      return `rgba(${r},${g},${b},${a.toFixed(3)})`;
    };

    let raf = 0;
    let dirty = true;
    const loop = () => {
      const now = performance.now() / 1000;
      while (trail.length && now - trail[0].t > LIFE) trail.shift();
      while (blobs.length && now - blobs[0].t > LIFE) blobs.shift();
      if (trail.length || blobs.length || dirty) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1], b = trail[i];
          const age = now - b.t;
          ctx.strokeStyle = colorAt(age);
          ctx.lineWidth = 1.6 - Math.min(0.8, age);
          if (age < 0.15) {
            // cheap glow: wide translucent under-stroke instead of shadowBlur
            const sw = ctx.strokeStyle, lw = ctx.lineWidth;
            ctx.strokeStyle = "rgba(255,90,31,0.22)";
            ctx.lineWidth = 7;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            ctx.strokeStyle = sw; ctx.lineWidth = lw;
          }
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        for (const bl of blobs) {
          const age = now - bl.t;
          const grow = Math.min(1, age / 0.18);
          const r = 2 + 4 * (1 - Math.pow(1 - grow, 3));
          ctx.fillStyle = colorAt(age);
          ctx.beginPath();
          // slightly squashed blob (molten plastic sagging onto the bed)
          ctx.ellipse(bl.x, bl.y + 2, r * 1.25, r, 0, 0, Math.PI * 2);
          ctx.fill();
          if (age < 0.35) {
            ctx.strokeStyle = `rgba(255,90,31,${0.5 * (1 - age / 0.35)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(bl.x, bl.y + 2, r + 8 * grow, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        dirty = trail.length > 0 || blobs.length > 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove("has-nozzle");
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      document.removeEventListener("pointerleave", leave);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <>
      <canvas ref={canvasRef} className="cursor-trail" aria-hidden="true" />
      <div ref={nozzleRef} className="cursor-nozzle" aria-hidden="true">
        <div className="cursor-nozzle__body">
          <svg viewBox="0 0 24 34" width="22" height="31">
            <rect x="4" y="0" width="16" height="3" rx="1" fill="#2b2d31" />
            <rect x="4" y="4" width="16" height="3" rx="1" fill="#2b2d31" />
            <rect x="10" y="7" width="4" height="5" fill="#8d9096" />
            <rect x="2" y="12" width="20" height="9" rx="1.5" fill="#8d9096" />
            <rect x="7" y="21" width="10" height="4" fill="#c9a04a" />
            <path d="M8 25h8l-3 7h-2z" fill="#e0a85a" />
            <circle cx="12" cy="32.5" r="1.6" fill="#FF5A1F" />
          </svg>
          <span className="cursor-nozzle__glow" />
        </div>
      </div>
    </>
  );
}
