"use client";
/**
 * usePrintReveal — `[data-print]` blocks inside `scope` rise into place once,
 * the first time they enter the viewport (staggered by document order).
 *
 * Deliberately NOT scrubbed: a scrubbed clip-path left headings half-cut with
 * glowing edges whenever the visitor stopped scrolling mid-way. The printing
 * metaphor lives in the 3D scenes; type should simply be there, crisp.
 */
import { useEffect, type RefObject } from "react";
import { useMachine } from "./store";

export function usePrintReveal(scope: RefObject<HTMLElement | null>) {
  const reduced = useMachine((s) => s.reducedMotion);

  useEffect(() => {
    const root = scope.current;
    if (!root) return;
    const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-print]"));
    if (reduced) return; // reduced motion: content is simply visible
    root.classList.add("rv");
    const io = new IntersectionObserver(
      (entries) => {
        let n = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          el.style.setProperty("--d", `${Math.min(n++, 5) * 80}ms`);
          el.classList.add("is-in");
          io.unobserve(el);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.01 },
    );
    blocks.forEach((b) => io.observe(b));
    return () => {
      io.disconnect();
      root.classList.remove("rv");
      blocks.forEach((b) => b.classList.add("is-in"));
    };
  }, [scope, reduced]);
}
