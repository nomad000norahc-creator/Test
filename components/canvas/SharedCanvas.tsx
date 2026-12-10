"use client";
/**
 * ONE WebGL canvas for the whole page. Every 3D scene is a drei <View> that
 * renders into a scissor rectangle tracking its DOM placeholder, so we pay for
 * a single GL context, one shader cache and one render loop.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor, View } from "@react-three/drei";
import { setLoop } from "@/lib/loop";
import * as THREE from "three";
import { machine } from "@/lib/store";
import { useEffect, useRef, useState, type RefObject } from "react";

/** Clears the full canvas before the views draw (negative priority → runs first). */
function FrameClear() {
  const ready = useRef(false);
  useFrame(({ gl }) => {
    gl.setScissorTest(false);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, true, true);
    if (!ready.current) {
      ready.current = true;
      // let the hero swap its static SVG for the live print after the first frame
      requestAnimationFrame(() => machine.set({ webglReady: true }));
    }
  }, -1);
  return null;
}

export default function SharedCanvas({ eventSource }: { eventSource: RefObject<HTMLElement | null> }) {
  // adaptive resolution: start at ≤1.5× and step down if frames drop
  const maxDpr = typeof window === "undefined" ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
  const [dpr, setDpr] = useState(maxDpr);
  useEffect(() => () => setLoop("render", null), []);
  return (
    <Canvas
      className="shared-canvas"
      eventSource={eventSource as RefObject<HTMLElement>}
      eventPrefix="client"
      dpr={dpr}
      frameloop="never"
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      flat={false}
      onCreated={({ gl, advance }) => {
        // R3F no longer runs its own rAF: the GSAP ticker (after Lenis) renders us
        // R3F's advance() takes a timestamp in SECONDS. We feed it a virtual clock
        // whose step is clamped, so a background tab or a long task can never
        // make the scenes jump forward.
        let last = performance.now();
        let virt = 0;
        setLoop("render", (nowMs) => {
          const step = Math.min(Math.max(nowMs - last, 0), 100) / 1000;
          last = nowMs;
          virt += step;
          advance(virt);
        });
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
      style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 1 }}
    >
      <PerformanceMonitor
        bounds={() => [45, 58]}
        flipflops={3}
        onDecline={() => setDpr((d) => Math.max(1, +(d - 0.25).toFixed(2)))}
        onIncline={() => setDpr((d) => Math.min(maxDpr, +(d + 0.25).toFixed(2)))}
      />
      <FrameClear />
      <View.Port />
    </Canvas>
  );
}
