"use client";
/**
 * usePrintReveal — every `[data-print]` block inside `scope` is "printed"
 * bottom-up as it scrolls in, in discrete layers, with a hot orange layer that
 * cools above it. Scrolling back un-prints in reverse (scrubbed).
 *
 * Drives two CSS custom properties consumed in globals.css:
 *   --p    0..1 printed fraction (quantised to layers)
 *   --heat-on  1 while the block is mid-print, else 0
 *
 * Also fires a "Z-hop" (lift → move → set down) when a section is entered.
 */
import { useEffect, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useMachine } from "./store";

export function usePrintReveal(scope: RefObject<HTMLElement | null>, opts: { layers?: number } = {}) {
  const reduced = useMachine((s) => s.reducedMotion);
  const booted = useMachine((s) => s.booted);
  const layers = opts.layers ?? 28;

  useEffect(() => {
    const root = scope.current;
    if (!root || !booted) return;
    gsap.registerPlugin(ScrollTrigger);
    const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-print]"));

    if (reduced) {
      // simple fade-in, no scrubbing
      root.classList.add("rm");
      const io = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("is-in")),
        { threshold: 0.15 },
      );
      blocks.forEach((b) => { b.style.setProperty("--p", "1"); io.observe(b); });
      return () => io.disconnect();
    }

    const triggers: ScrollTrigger[] = blocks.map((el) => {
      const tall = el.offsetHeight > window.innerHeight * 0.5;
      return ScrollTrigger.create({
        trigger: el,
        start: tall ? "top 98%" : "top 96%",
        end: tall ? "top 25%" : "top 52%",
        scrub: true,
        onUpdate(self) {
          const p = Math.ceil(self.progress * layers) / layers;
          el.style.setProperty("--p", p.toFixed(3));
          el.style.setProperty("--heat-on", p > 0 && p < 1 ? "1" : "0");
        },
        onRefresh(self) {
          const p = Math.ceil(self.progress * layers) / layers;
          el.style.setProperty("--p", p.toFixed(3));
        },
      });
    });

    // Z-hop on section entry
    const hop = ScrollTrigger.create({
      trigger: root,
      start: "top 70%",
      end: "bottom 30%",
      onEnter: () => zhop(root),
      onEnterBack: () => zhop(root),
    });

    return () => {
      triggers.forEach((t) => t.kill());
      hop.kill();
    };
  }, [scope, reduced, booted, layers]);
}

function zhop(el: HTMLElement) {
  const inner = el.querySelector<HTMLElement>("[data-zhop]") ?? el;
  inner.classList.remove("zhop");
  void inner.offsetWidth; // restart animation
  inner.classList.add("zhop");
}
