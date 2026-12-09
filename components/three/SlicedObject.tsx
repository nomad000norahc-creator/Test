"use client";
/**
 * SlicedObject — any mesh, printed bottom-up and inspectable with an X-ray plane.
 *
 * progress: () => number   pulled every frame (scroll-driven, no React re-render)
 * xray:     boolean        sweeps a horizontal cutting plane through the part
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createGhostMaterial, createSliceMaterial } from "./sliceMaterial";
import { Nozzle } from "./Nozzle";
import { machineAudio } from "@/lib/audio";

export interface SlicedObjectProps {
  geometry: THREE.BufferGeometry;
  color: string;
  infill?: "honeycomb" | "gyroid";
  progress: () => number;
  xray?: boolean;
  showNozzle?: boolean;
  layers?: number;
  spin?: number;
  roughness?: number;
  metalness?: number;
}

export function SlicedObject({
  geometry,
  color,
  infill = "gyroid",
  progress,
  xray = false,
  showNozzle = true,
  layers = 80,
  spin = 0.15,
  roughness,
  metalness,
}: SlicedObjectProps) {
  const material = useMemo(() => createSliceMaterial(color, { infill, roughness, metalness }), [color, infill, roughness, metalness]);
  const ghost = useMemo(() => createGhostMaterial(), []);
  useEffect(() => () => { material.dispose(); ghost.dispose(); }, [material, ghost]);

  const height = useMemo(() => {
    geometry.computeBoundingBox();
    return geometry.boundingBox!.max.y;
  }, [geometry]);
  const radius = useMemo(() => {
    const b = geometry.boundingBox!;
    return Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.5;
  }, [geometry]);

  const group = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const nozzle = useRef<THREE.Group>(null);
  const plane = useRef<THREE.Mesh>(null);
  const s = useRef({ x: 0, cutT: 0, lastLayer: -1 });
  const camLocal = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, clock }, dt) => {
    const u = material.userData.uniforms;
    const p = THREE.MathUtils.clamp(progress(), 0, 1);
    // quantise to layers: the print grows in discrete steps like a real machine
    const layer = Math.floor(p * layers);
    const printY = p >= 1 ? height + 1 : (layer / layers) * height;
    u.uPrintY.value = printY;
    u.uHeight.value = height;
    u.uLayerH.value = height / layers / 2;
    u.uPrinting.value = p > 0 && p < 1 ? 1 : 0;
    if (layer !== s.current.lastLayer && p > 0 && p < 1) machineAudio.tick(0.5);
    s.current.lastLayer = layer;

    // X-ray sweep: plane enters from the top then breathes through the part
    s.current.x = THREE.MathUtils.damp(s.current.x, xray ? 1 : 0, 6, dt);
    if (xray) s.current.cutT += dt; else s.current.cutT = 0;
    const sweep = Math.min(1, s.current.cutT / 1.2);
    const breathe = 0.5 + 0.18 * Math.sin(s.current.cutT * 1.3);
    const cutY = height * (1.05 - sweep * (1.05 - breathe));
    u.uXray.value = s.current.x > 0.02 ? 1 : 0;
    u.uCutY.value = cutY;
    ghost.uniforms.uCutY.value = cutY;
    ghost.uniforms.uOpacity.value = s.current.x * (p >= 1 ? 1 : 0);

    if (group.current) group.current.rotation.y += dt * spin * (xray ? 0.3 : 1);
    if (mesh.current) {
      mesh.current.updateMatrixWorld();
      camLocal.copy(camera.position);
      mesh.current.worldToLocal(camLocal);
      u.uCamLocal.value.copy(camLocal);
    }
    if (plane.current) {
      plane.current.position.y = cutY;
      const m = plane.current.material as THREE.MeshBasicMaterial;
      m.opacity = s.current.x * 0.16;
      plane.current.visible = s.current.x > 0.02;
    }
    if (nozzle.current) {
      const printing = p > 0 && p < 1;
      nozzle.current.visible = showNozzle && printing;
      const a = clock.elapsedTime * 7;
      nozzle.current.position.set(Math.cos(a) * radius * 0.6, printY + 0.02, Math.sin(a * 1.3) * radius * 0.6);
    }
  });

  return (
    <group ref={group}>
      <mesh ref={mesh} geometry={geometry} material={material} castShadow />
      <mesh geometry={geometry} material={ghost} />
      <mesh ref={plane} rotation-x={-Math.PI / 2} visible={false}>
        <planeGeometry args={[radius * 3, radius * 3]} />
        <meshBasicMaterial color="#3EE6D1" transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {showNozzle && (
        <group ref={nozzle} visible={false}>
          <Nozzle size={0.12} heat={1} light={false} />
        </group>
      )}
    </group>
  );
}
