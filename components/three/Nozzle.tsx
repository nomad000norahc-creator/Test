"use client";
/**
 * Procedural hot-end: heater block, heat-break, brass nozzle and a glowing tip.
 * `heat` (0..1) drives the tip glow, the additive bloom sprite and an orange point light.
 */
import { forwardRef, useMemo } from "react";
import * as THREE from "three";

let glowTex: THREE.Texture | null = null;
/** Radial gradient texture used as a cheap bloom (no post-processing pass needed). */
export function getGlowTexture() {
  if (glowTex || typeof document === "undefined") return glowTex!;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, "rgba(255,180,120,1)");
  grd.addColorStop(0.18, "rgba(255,90,31,0.75)");
  grd.addColorStop(0.5, "rgba(255,90,31,0.18)");
  grd.addColorStop(1, "rgba(255,90,31,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

export interface NozzleHandle {
  group: THREE.Group;
  setHeat: (h: number) => void;
}

export const Nozzle = forwardRef<THREE.Group, { size?: number; heat?: number; light?: boolean }>(function Nozzle(
  { size = 1, heat = 1, light = true },
  ref,
) {
  const mats = useMemo(() => {
    const tip = new THREE.MeshStandardMaterial({ color: "#c58b3a", metalness: 0.9, roughness: 0.25, emissive: "#FF5A1F" });
    return {
      block: new THREE.MeshStandardMaterial({ color: "#8d9096", metalness: 0.75, roughness: 0.35 }),
      sink: new THREE.MeshStandardMaterial({ color: "#2b2d31", metalness: 0.6, roughness: 0.5 }),
      brass: new THREE.MeshStandardMaterial({ color: "#c9a04a", metalness: 0.95, roughness: 0.22 }),
      tip,
    };
  }, []);
  mats.tip.emissiveIntensity = 0.3 + heat * 3.2;

  return (
    <group ref={ref} scale={size} name="nozzle">
      {/* heat sink fins */}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[0, 1.55 + i * 0.16, 0]} material={mats.sink}>
          <cylinderGeometry args={[0.42, 0.42, 0.08, 20]} />
        </mesh>
      ))}
      {/* heat break */}
      <mesh position={[0, 1.1, 0]} material={mats.block}>
        <cylinderGeometry args={[0.1, 0.1, 0.7, 12]} />
      </mesh>
      {/* heater block */}
      <mesh position={[0, 0.62, 0]} material={mats.block}>
        <boxGeometry args={[0.95, 0.5, 0.7]} />
      </mesh>
      {/* brass nozzle body (hex) + cone */}
      <mesh position={[0, 0.28, 0]} material={mats.brass}>
        <cylinderGeometry args={[0.2, 0.2, 0.2, 6]} />
      </mesh>
      <mesh position={[0, 0.1, 0]} material={mats.tip}>
        <cylinderGeometry args={[0.18, 0.03, 0.2, 16]} />
      </mesh>
      {/* bloom sprite */}
      <sprite position={[0, 0.02, 0]} scale={[0.9 + heat * 0.6, 0.9 + heat * 0.6, 1]}>
        <spriteMaterial
          map={getGlowTexture()}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          transparent
          opacity={Math.min(1, heat * 1.1)}
        />
      </sprite>
      {light && <pointLight position={[0, -0.05, 0]} color="#FF6A2A" intensity={heat * 2.5} distance={3} decay={2} />}
    </group>
  );
});
