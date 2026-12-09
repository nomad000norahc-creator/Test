"use client";
/**
 * 5 · MATERIALS — liquid filament.
 * Drag a spool: a strand unwinds and flows across the screen with Verlet rope
 * physics. The whole section's accent shifts to that material.
 *   TPU  → low stiffness + high restitution (visibly bouncy)
 *   Resin→ translucent with fresnel edges + inner caustic (fake refraction)
 *   CF   → matte with a woven dash sheen
 * Keyboard: Enter / Space on a spool auto-unwinds a strand.
 */
import { useEffect, useRef, useState } from "react";
import { MATERIALS, T, type Material } from "@/content/site";
import { machine, useMachine } from "@/lib/store";
import { usePrintReveal } from "@/lib/usePrintReveal";

interface Pt { x: number; y: number; px: number; py: number; }
interface Strand {
  mat: Material;
  pts: Pt[];
  spoolIdx: number;
  dragging: boolean;
  /** auto target for keyboard-driven unwinds */
  auto?: { x: number; y: number; t: number };
  releasedAt: number;
  rewind: number; // 0..1 retract progress
}

const MAX_STRANDS = 4;
const LIFETIME = 5.5; // seconds a released strand stays before rewinding

export function Materials() {
  const ref = useRef<HTMLElement>(null);
  usePrintReveal(ref);
  const lang = useMachine((s) => s.lang);
  const t = T[lang];
  const [active, setActive] = useState<Material>(MATERIALS[0]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const spoolRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const strands = useRef<Strand[]>([]);
  const pointer = useRef({ x: 0, y: 0 });
  const spin = useRef<number[]>(MATERIALS.map(() => 0));

  const choose = (m: Material) => {
    setActive(m);
    machine.set({ materialAccent: m.color, hudMaterial: m.name });
  };

  const local = (clientX: number, clientY: number) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  };
  const anchorOf = (i: number) => {
    const el = spoolRefs.current[i];
    const sec = ref.current;
    if (!el || !sec) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    const s = sec.getBoundingClientRect();
    return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top };
  };

  const spawn = (i: number, auto?: boolean) => {
    const m = MATERIALS[i];
    choose(m);
    const a = anchorOf(i);
    const s: Strand = {
      mat: m,
      spoolIdx: i,
      pts: [{ x: a.x, y: a.y, px: a.x, py: a.y }, { x: a.x, y: a.y + 1, px: a.x, py: a.y + 1 }],
      dragging: !auto,
      releasedAt: 0,
      rewind: 0,
    };
    if (auto) {
      const sec = ref.current!.getBoundingClientRect();
      s.auto = { x: sec.width * (0.15 + Math.random() * 0.7), y: a.y - 160 - Math.random() * 140, t: 0 };
      s.dragging = true;
    }
    strands.current.push(s);
    if (strands.current.length > MAX_STRANDS) strands.current.shift();
    return s;
  };

  // ── pointer drag
  useEffect(() => {
    const move = (e: PointerEvent) => { pointer.current = local(e.clientX, e.clientY); };
    const up = () => {
      strands.current.forEach((s) => {
        if (s.dragging && !s.auto) { s.dragging = false; s.releasedAt = performance.now() / 1000; }
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  // ── simulation + rendering loop (only runs while the section is near view)
  useEffect(() => {
    const cv = canvasRef.current!;
    const ctx = cv.getContext("2d")!;
    const sec = ref.current!;
    let raf = 0, running = false, dpr = 1, W = 0, H = 0;
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = sec.offsetWidth; H = sec.offsetHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      cv.style.width = W + "px"; cv.style.height = H + "px";
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(sec);

    const step = (now: number) => {
      const list = strands.current;
      for (let si = list.length - 1; si >= 0; si--) {
        const s = list[si];
        const { stiffness, damping, gravity, segLen } = s.mat.physics;
        const bounce = s.mat.id === "tpu" ? 0.75 : 0.15;
        const anchor = anchorOf(s.spoolIdx);
        // end target: pointer, keyboard auto target, or free
        let target: { x: number; y: number } | null = null;
        if (s.dragging) {
          if (s.auto) {
            s.auto.t += 1 / 60;
            const k = Math.min(1, s.auto.t / 0.9);
            const e = 1 - Math.pow(1 - k, 3);
            target = { x: anchor.x + (s.auto.x - anchor.x) * e, y: anchor.y + (s.auto.y - anchor.y) * e };
            if (k >= 1) { s.dragging = false; s.releasedAt = now; }
          } else target = pointer.current;
        }
        // unwind: grow the strand to keep slack between spool and target
        if (target && s.rewind === 0) {
          const d = Math.hypot(target.x - anchor.x, target.y - anchor.y);
          const want = Math.min(140, Math.ceil((d * 1.2) / segLen) + 2);
          while (s.pts.length < want) {
            const p0 = s.pts[0];
            s.pts.splice(1, 0, { x: p0.x, y: p0.y + 0.5, px: p0.x, py: p0.y + 0.5 });
            spin.current[s.spoolIdx] += segLen * 1.4;
          }
        }
        // rewind after lifetime: strand is reeled back into the spool
        if (!s.dragging && now - s.releasedAt > LIFETIME) {
          s.rewind += 1 / 60;
          if (s.pts.length > 2) {
            s.pts.splice(1, 1);
            spin.current[s.spoolIdx] -= segLen * 1.4;
          }
          if (s.pts.length <= 2) { list.splice(si, 1); continue; }
        }
        // verlet integrate
        for (let i = 1; i < s.pts.length; i++) {
          const p = s.pts[i];
          const vx = (p.x - p.px) * damping, vy = (p.y - p.py) * damping;
          p.px = p.x; p.py = p.y;
          p.x += vx; p.y += vy + gravity;
          // floor = bottom of the section; walls = section sides
          if (p.y > H - 6) { p.y = H - 6; p.py = p.y + vy * bounce; p.px = p.x - vx * 0.8; }
          if (p.x < 4) { p.x = 4; p.px = p.x + vx * bounce; }
          if (p.x > W - 4) { p.x = W - 4; p.px = p.x + vx * bounce; }
        }
        // constraints
        const iters = s.mat.id === "tpu" ? 4 : 14;
        for (let it = 0; it < iters; it++) {
          s.pts[0].x = anchor.x; s.pts[0].y = anchor.y;
          if (target) { const e = s.pts[s.pts.length - 1]; e.x = target.x; e.y = target.y; }
          for (let i = 0; i < s.pts.length - 1; i++) {
            const a = s.pts[i], b = s.pts[i + 1];
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 0.0001;
            const diff = ((d - segLen) / d) * 0.5 * stiffness;
            const ox = dx * diff, oy = dy * diff;
            if (i === 0) { b.x -= ox * 2; b.y -= oy * 2; } // spool end is pinned
            else { a.x += ox; a.y += oy; b.x -= ox; b.y -= oy; }
          }
        }
      }
    };

    const strokePath = (pts: Pt[]) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const l = pts[pts.length - 1];
      ctx.lineTo(l.x, l.y);
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const s of strands.current) {
        if (s.pts.length < 2) continue;
        const c = s.mat.color;
        const r = s.mat.render;
        const w = 5;
        // contact shadow
        ctx.save();
        ctx.translate(0, 6);
        ctx.strokeStyle = "rgba(0,0,0,0.12)";
        ctx.lineWidth = w + 9;
        strokePath(s.pts); ctx.stroke();
        ctx.strokeStyle = "rgba(0,0,0,0.2)";
        ctx.lineWidth = w + 3;
        ctx.stroke();
        ctx.restore();
        if (r === "translucent") {
          ctx.globalAlpha = 0.28; ctx.strokeStyle = c; ctx.lineWidth = w + 2; strokePath(s.pts); ctx.stroke();
          ctx.globalAlpha = 0.9; ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 1;
          ctx.save(); ctx.translate(0, -w / 2); strokePath(s.pts); ctx.stroke(); ctx.restore();
          ctx.save(); ctx.translate(0, w / 2); strokePath(s.pts); ctx.stroke(); ctx.restore();
          ctx.globalCompositeOperation = "lighter";
          ctx.globalAlpha = 0.35; ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.setLineDash([2, 14]);
          strokePath(s.pts); ctx.stroke();
          ctx.setLineDash([]); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
          continue;
        }
        ctx.strokeStyle = c; ctx.lineWidth = w; strokePath(s.pts); ctx.stroke();
        // shading underside
        ctx.save(); ctx.translate(0, 1.4);
        ctx.strokeStyle = "rgba(0,0,0,0.28)"; ctx.lineWidth = w * 0.45; strokePath(s.pts); ctx.stroke(); ctx.restore();
        if (r === "woven") {
          ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = w * 0.7; ctx.setLineDash([3, 3]);
          strokePath(s.pts); ctx.stroke();
          ctx.lineDashOffset = 3; ctx.strokeStyle = "rgba(0,0,0,0.3)"; strokePath(s.pts); ctx.stroke();
          ctx.setLineDash([]); ctx.lineDashOffset = 0;
        } else if (r !== "matte") {
          ctx.save(); ctx.translate(0, -1.3);
          ctx.strokeStyle = r === "glossy" ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.35)";
          ctx.lineWidth = r === "glossy" ? 1.1 : 1.4; strokePath(s.pts); ctx.stroke(); ctx.restore();
        }
      }
      // spin the spools
      spoolRefs.current.forEach((el, i) => {
        const svg = el?.querySelector<SVGElement>(".spool__reel");
        if (svg) svg.style.transform = `rotate(${spin.current[i]}deg)`;
      });
    };

    const loop = () => {
      const now = performance.now() / 1000;
      step(now);
      draw();
      raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !running) { running = true; raf = requestAnimationFrame(loop); }
      else if (!e.isIntersecting && running) { running = false; cancelAnimationFrame(raf); }
    });
    io.observe(sec);
    return () => { io.disconnect(); ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  return (
    <section
      id="materials"
      ref={ref}
      className="section materials"
      aria-labelledby="materials-title"
      style={{ ["--accent" as string]: active.color }}
    >
      <canvas ref={canvasRef} className="materials__canvas" aria-hidden="true" />
      <div data-zhop className="materials__inner">
        <header className="section__head">
          <p className="kicker mono" data-print>{t.materialsKicker}</p>
          <h2 id="materials-title" className="display h2" data-print>{t.materialsTitle}</h2>
          <p className="hint mono" data-print>{t.materialsHint}</p>
        </header>
        <div className="materials__info" data-print aria-live="polite">
          <span className="materials__name display">{active.name}</span>
          <span className="mono materials__temp">{active.temp}</span>
          <p>{active.blurb[lang]}</p>
        </div>
        <ul className="spools" role="list">
          {MATERIALS.map((m, i) => (
            <li key={m.id}>
              <button
                ref={(el) => { spoolRefs.current[i] = el; }}
                type="button"
                className={`spool ${active.id === m.id ? "is-active" : ""}`}
                style={{ ["--c" as string]: m.color }}
                aria-pressed={active.id === m.id}
                aria-label={`${m.name} — ${m.blurb[lang]}`}
                onPointerDown={(e) => {
                  if (e.pointerType !== "mouse" || e.button === 0) {
                    pointer.current = local(e.clientX, e.clientY);
                    spawn(i);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); spawn(i, true); }
                }}
                data-mat={m.render}
              >
                <svg viewBox="0 0 100 100" className="spool__svg" aria-hidden="true">
                  <g className="spool__reel">
                    <circle cx="50" cy="50" r="47" className="spool__flange" />
                    <circle cx="50" cy="50" r="40" fill="var(--c)" className="spool__wound" />
                    {[34, 28, 22].map((r) => (
                      <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="1" />
                    ))}
                    <circle cx="50" cy="50" r="16" className="spool__hub" />
                    {[0, 60, 120, 180, 240, 300].map((a) => (
                      <circle key={a} cx={50 + Math.cos((a * Math.PI) / 180) * 10} cy={50 + Math.sin((a * Math.PI) / 180) * 10} r="2.2" fill="#0B0B0C" />
                    ))}
                    <circle cx="50" cy="50" r="5" fill="#0B0B0C" />
                  </g>
                </svg>
                <span className="spool__label mono">{m.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
