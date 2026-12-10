"use client";
/**
 * LazyView — a DOM slot that mounts its 3D scene only when the section
 * approaches the viewport (rootMargin), then keeps it alive. Off-screen views
 * are skipped by the renderer, so idle sections cost nothing per frame.
 */
import { View, PerspectiveCamera } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { machine, useMachine } from "@/lib/store";

/* ── Progressive warm-up ─────────────────────────────────────────────
 * Entering a section used to stall for 100–200 ms: geometry build + shader
 * compile on first sight. Once the hero is up and the page is idle, we mount
 * every remaining view one at a time (top → bottom, one per idle slot), so by
 * the time the user scrolls there everything is built and compiled. */
const queue: { el: HTMLElement; wake: () => void }[] = [];
let warmScheduled = false;

function scheduleWarm() {
  if (warmScheduled || typeof window === "undefined") return;
  warmScheduled = true;
  const idle = (fn: () => void) =>
    typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 200);
  const next = () => {
    queue.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const item = queue.shift();
    if (!item) return;
    item.wake();
    window.setTimeout(() => idle(next), 350);
  };
  const start = () => window.setTimeout(() => idle(next), 2200);
  const st = machine.get();
  if (st.booted && st.webglReady) start();
  else {
    const unsub = machine.subscribe(() => {
      const s = machine.get();
      if (s.booted && s.webglReady) { unsub(); start(); }
    });
  }
}

/* ── Studio reflections ──────────────────────────────────────────────
 * Without an environment map, metals render as flat black and plastics look
 * like clay. One procedural studio (RoomEnvironment → PMREM, no download) is
 * baked once and shared by every view's scene. */
let envTex: THREE.Texture | null = null;
function getEnv(gl: THREE.WebGLRenderer) {
  if (envTex) return envTex;
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  envTex = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  pmrem.dispose();
  return envTex;
}

function StudioEnvironment({ intensity = 0.45 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.environment = getEnv(gl);
    scene.environmentIntensity = intensity;
    return () => { scene.environment = null; };
  }, [gl, scene, intensity]);
  return null;
}

/** Compiles the view's shaders off the critical path as soon as it mounts. */
function Precompile() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const id = window.setTimeout(() => {
      try { void gl.compileAsync(scene, camera); } catch { /* not fatal */ }
    }, 0);
    return () => window.clearTimeout(id);
  }, [gl, scene, camera]);
  return null;
}

export interface LazyViewProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** how far ahead (in viewport heights) to start loading */
  ahead?: number;
  camera?: { position: [number, number, number]; fov?: number; target?: [number, number, number] };
  /** default lights; disable to provide your own */
  lights?: boolean;
  label?: string;
}

export function LazyView({ children, className, style, ahead = 1, camera, lights = true, label }: LazyViewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  // while a case-study modal is open the canvas sits above the page: hide page views
  const modal = useMachine((s) => s.modal);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } },
      { rootMargin: `${ahead * 100}% 0px ${ahead * 100}% 0px` },
    );
    io.observe(el);
    // phones keep pure lazy-loading (memory); desktops pre-warm in the background
    let item: { el: HTMLElement; wake: () => void } | null = null;
    if (!machine.get().coarsePointer) {
      item = { el, wake: () => setNear(true) };
      queue.push(item);
      scheduleWarm();
    }
    return () => {
      io.disconnect();
      if (item) { const i = queue.indexOf(item); if (i >= 0) queue.splice(i, 1); }
    };
  }, [ahead]);

  const cam = camera ?? { position: [0, 1.2, 3.2] as [number, number, number], fov: 35 };

  return (
    <div ref={ref} className={className} style={style} role={label ? "img" : undefined} aria-label={label}>
      {near && (
        <View className="view-fill" visible={!modal}>
          <PerspectiveCamera
            makeDefault
            position={cam.position}
            fov={cam.fov ?? 35}
            near={0.05}
            far={100}
            onUpdate={(c) => c.lookAt(...(cam.target ?? [0, 0.4, 0]))}
          />
          {lights && <StudioLights />}
          <StudioEnvironment />
          {children}
          <Precompile />
        </View>
      )}
    </div>
  );
}

/** Grazing key light makes layer lines readable; warm rim from the hot-end side. */
export function StudioLights() {
  return (
    <>
      <ambientLight intensity={0.25} />
      <hemisphereLight args={["#d9e6ff", "#1a1410", 0.55]} />
      <directionalLight position={[3, 2.2, 2]} intensity={2.2} color="#fff4e8" />
      <directionalLight position={[-3, 1.2, -2]} intensity={0.9} color="#3EE6D1" />
      <directionalLight position={[0, -1, 3]} intensity={0.25} color="#FF5A1F" />
    </>
  );
}
