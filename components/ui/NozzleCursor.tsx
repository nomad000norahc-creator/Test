"use client";
/**
 * Cooling filament trail behind the (native) cursor.
 *  - a thin line: hot orange → grey → gone in under a second
 *  - over clickable elements the filament "retracts" (trail stops)
 *  - click = a tiny blob of extrusion
 * The system cursor is never hidden: precision and familiarity beat novelty.
 * Disabled on touch devices and for prefers-reduced-motion.
 */
import { useEffect, useRef } from "react";
import { useMachine } from "@/lib/store";

const LIFE = 0.9; // seconds
const INTERACTIVE = "a, button, input, textarea, select, label, summary, [role='button'], [data-cursor='hover']";

interface P { x: number; y: number; t: number; }

export function NozzleCursor() {
  const coarse = useMachine((s) => s.coarsePointer);
  const reduced = useMachine((s) => s.reducedMotion);
  const enabled = !coarse && !reduced;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const cv = canvasRef.current!;
    const ctx = cv.getContext("2d")!;
    let dpr = 1;
    const resize = () => {
      dpr = 1; // a soft trail needs no retina buffer (¼ the fill cost)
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
      if (!visible) visible = true;
      const target = e.target as Element | null;
      const hit = !!target?.closest?.(INTERACTIVE);
      if (hit !== retracted) {
        retracted = hit;
        if (hit) trail.length = 0; // filament snaps back into the nozzle
      }
      if (!retracted) trail.push({ x, y, t: performance.now() / 1000 });
    };
    const down = () => {
      blobs.push({ x, y, t: performance.now() / 1000 });
    };
    const up = () => {};
    const leave = () => { visible = false; };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    document.addEventListener("pointerleave", leave);

    // orange (#FF5A1F) → bone-grey (#8a867f) as it cools
    const colorAt = (age: number) => {
      const k = Math.min(1, age / 0.35);
      const r = Math.round(255 + (138 - 255) * k);
      const g = Math.round(90 + (134 - 90) * k);
      const b = Math.round(31 + (127 - 31) * k);
      const a = 0.75 * (1 - Math.max(0, (age - 0.35) / (LIFE - 0.35)));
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
            ctx.strokeStyle = "rgba(255,90,31,0.14)";
            ctx.lineWidth = 5;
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
    </>
  );
}
