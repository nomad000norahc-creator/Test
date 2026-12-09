"use client";
/**
 * ONE WebGL canvas for the whole page. Every 3D scene is a drei <View> that
 * renders into a scissor rectangle tracking its DOM placeholder, so we pay for
 * a single GL context, one shader cache and one render loop.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { View } from "@react-three/drei";
import * as THREE from "three";
import { machine } from "@/lib/store";
import { useRef, type RefObject } from "react";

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
  return (
    <Canvas
      className="shared-canvas"
      eventSource={eventSource as RefObject<HTMLElement>}
      eventPrefix="client"
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      flat={false}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
      style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 1 }}
    >
      <FrameClear />
      <View.Port />
    </Canvas>
  );
}
