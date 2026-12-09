"use client";
/**
 * LazyView — a DOM slot that mounts its 3D scene only when the section
 * approaches the viewport (rootMargin), then keeps it alive. Off-screen views
 * are skipped by the renderer, so idle sections cost nothing per frame.
 */
import { View, PerspectiveCamera } from "@react-three/drei";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMachine } from "@/lib/store";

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
    return () => io.disconnect();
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
          {children}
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
