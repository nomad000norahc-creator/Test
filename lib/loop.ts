/**
 * One heartbeat for the whole page.
 * A single GSAP ticker callback runs, in this order, every animation frame:
 *   1. scroll   — Lenis advances the smooth scroll (→ ScrollTrigger.update)
 *   2. after    — scroll telemetry (HUD, sounds) reads the fresh position
 *   3. render   — the shared WebGL canvas (R3F `advance`)
 * so the 3D views and the DOM they track always come from the same scroll
 * position: no one-frame drift between the print and the page.
 */
import { gsap } from "gsap";

type Fn = (timeMs: number) => void;
const slots: { scroll: Fn | null; after: Fn | null; render: Fn | null } = { scroll: null, after: null, render: null };
let installed = false;

export function setLoop(slot: keyof typeof slots, fn: Fn | null) {
  slots[slot] = fn;
  if (!installed && typeof window !== "undefined") {
    installed = true;
    gsap.ticker.lagSmoothing(0);
    gsap.ticker.add((time) => {
      const ms = time * 1000;
      slots.scroll?.(ms);
      slots.after?.(ms);
      slots.render?.(performance.now());
    });
  }
}
