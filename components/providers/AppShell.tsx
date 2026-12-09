"use client";
/**
 * AppShell — the "machine controller".
 *  - detects reduced motion / coarse pointer
 *  - runs Lenis smooth scroll synced to GSAP ScrollTrigger (one ticker)
 *  - publishes live scroll telemetry for the HUD and 3D scenes
 *  - mirrors <html lang/dir> for the EN/FA switch
 *  - mounts the single shared WebGL canvas (lazily, after first paint)
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { machine, scrollState, useMachine } from "@/lib/store";
import { machineAudio } from "@/lib/audio";

const SharedCanvas = dynamic(() => import("@/components/canvas/SharedCanvas"), { ssr: false });

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

/** Exposed so components can scroll programmatically (CTA → section). */
export let lenisInstance: Lenis | null = null;

export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  if (lenisInstance) lenisInstance.scrollTo(el, { offset: -20, duration: 1.4 });
  else el.scrollIntoView({ behavior: machine.get().reducedMotion ? "auto" : "smooth" });
}

export function AppShell({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState(false);
  const booted = useMachine((s) => s.booted);
  const reduced = useMachine((s) => s.reducedMotion);
  const lang = useMachine((s) => s.lang);
  const complete = useMachine((s) => s.complete);
  const modal = useMachine((s) => s.modal);

  // ── environment detection
  useEffect(() => {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cp = window.matchMedia("(pointer: coarse)");
    const apply = () => machine.set({ reducedMotion: rm.matches, coarsePointer: cp.matches });
    apply();
    rm.addEventListener("change", apply);
    cp.addEventListener("change", apply);
    let saved: string | null = null;
    try { saved = localStorage.getItem("lang"); } catch { /* storage unavailable (sandboxed frame) */ }
    if (saved === "fa" || saved === "en") machine.set({ lang: saved });
    else if (new URLSearchParams(location.search).get("lang") === "fa") machine.set({ lang: "fa" });
    // late font swaps change layout → re-measure scroll triggers
    document.fonts?.ready.then(() => ScrollTrigger.refresh());
    // mount the WebGL canvas after first paint so it never blocks LCP
    const hasIdle = "requestIdleCallback" in window;
    const id = hasIdle
      ? window.requestIdleCallback(() => setCanvas(true), { timeout: 600 })
      : window.setTimeout(() => setCanvas(true), 200);
    return () => {
      rm.removeEventListener("change", apply);
      cp.removeEventListener("change", apply);
      if (hasIdle) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
    };
  }, []);

  // ── language → <html lang dir>
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
    try { localStorage.setItem("lang", lang); } catch { /* ignore */ }
    ScrollTrigger.refresh();
  }, [lang]);

  // ── smooth scroll (disabled for reduced motion)
  useEffect(() => {
    if (reduced) return;
    const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9, smoothWheel: true });
    lenisInstance = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisInstance = null;
    };
  }, [reduced]);

  // ── lock scroll while the bed-leveling loader runs
  useEffect(() => {
    document.documentElement.classList.toggle("is-booting", !booted);
    if (!booted) lenisInstance?.stop();
    else {
      lenisInstance?.start();
      ScrollTrigger.refresh();
    }
  }, [booted]);

  // ── scroll telemetry (rAF; never triggers React renders)
  useEffect(() => {
    let raf = 0;
    let lastY = window.scrollY;
    const loop = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const y = window.scrollY;
      scrollState.y = y;
      scrollState.velocity = y - lastY;
      scrollState.progress = Math.min(1, Math.max(0, y / max));
      if (Math.abs(y - lastY) > 2) machineAudio.tick(Math.min(1, Math.abs(y - lastY) / 30));
      lastY = y;
      const st = machine.get();
      if (!st.complete && scrollState.progress > 0.995 && st.booted) machine.set({ complete: true });
      else if (st.complete && scrollState.progress < 0.97) machine.set({ complete: false });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("modal-open", modal);
  }, [modal]);

  // ── print complete: beep + bed cools + part releases (1px settle)
  useEffect(() => {
    document.documentElement.classList.toggle("print-complete", complete);
    if (complete) machineAudio.beep();
    else machineAudio.spinUp();
  }, [complete]);

  return (
    <div ref={root} id="app-root" className="app-root">
      {canvas && <SharedCanvas eventSource={root} />}
      {children}
    </div>
  );
}
