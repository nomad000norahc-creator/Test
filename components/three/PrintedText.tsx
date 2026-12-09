"use client";
/**
 * PrintedText — prints any string as real extruded filament, live.
 * Used by the Hero (brand name) and the "Print Your Word" signature moment.
 *
 * Order per layer: outer wall → inner wall → gyroid infill (or ±45° skin on
 * bottom / top layers). Fresh filament glows orange then cools to bone white.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { generateTextToolpath } from "@/lib/toolpath";
import { buildExtrusionGeometry, createExtrusionMaterial, indexCountAt, type ExtrusionBuild } from "./extrusion";
import { Nozzle } from "./Nozzle";
import { machineAudio } from "@/lib/audio";

export const DISPLAY_FONT = '"Unbounded Variable", "Vazirmatn Variable", system-ui, sans-serif';

export interface PrintedTextProps {
  text: string;
  /** seconds for the whole job */
  duration?: number;
  /** start printing (time-based); false = hold at current progress */
  playing?: boolean;
  /** render the finished object immediately (reduced motion) */
  instant?: boolean;
  /** world width to fit the text into */
  fitWidth?: number;
  quality?: "high" | "low";
  rtl?: boolean;
  /** 1-in-20 easter egg: spaghetti failure + auto recovery */
  spaghetti?: boolean;
  /** stand the finished part up and turntable it */
  showcase?: boolean;
  showNozzle?: boolean;
  onBuilt?: () => void;
  onDone?: () => void;
  onFailure?: (phase: "start" | "recovered") => void;
}

interface Built extends ExtrusionBuild {
  width: number;
  depth: number;
  layerHeight: number;
}

export function PrintedText({
  text,
  duration = 6,
  playing = true,
  instant = false,
  fitWidth = 8,
  quality = "high",
  rtl = false,
  spaghetti = false,
  showcase = false,
  showNozzle = true,
  onBuilt,
  onDone,
  onFailure,
}: PrintedTextProps) {
  const [built, setBuilt] = useState<Built | null>(null);

  // ── Generate the toolpath once fonts are ready (canvas needs the real face).
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        await document.fonts.load(`900 64px ${DISPLAY_FONT}`, text);
      } catch {
        /* fall back to whatever font is available */
      }
      if (cancelled) return;
      // longer strings get a coarser grid so geometry stays bounded
      const len = Math.max(1, text.length);
      const baseCells = quality === "high" ? 64 : 40;
      const cellsTall = Math.round(Math.max(26, Math.min(baseCells, (baseCells * 12) / Math.max(len, 6))));
      const tp = generateTextToolpath({
        text,
        fontFamily: DISPLAY_FONT,
        cellsTall,
        layers: quality === "high" ? 8 : 5,
        lineWidth: cellsTall / 26,
        infillPeriod: cellsTall / 5.2,
        layerCells: cellsTall / 52,
        scale: 1 / cellsTall,
        rtl,
      });
      const ex = buildExtrusionGeometry(tp);
      if (cancelled) { ex.geometry.dispose(); return; }
      setBuilt({ ...ex, width: tp.width, depth: tp.depth, layerHeight: tp.layerHeight });
    };
    run();
    return () => { cancelled = true; };
  }, [text, quality, rtl]);

  useEffect(() => () => built?.geometry.dispose(), [built]);
  useEffect(() => { if (built) onBuilt?.(); }, [built]); // eslint-disable-line react-hooks/exhaustive-deps

  const material = useMemo(
    () => createExtrusionMaterial({ layerHeight: built?.layerHeight ?? 0.02, coolWindow: 0.6 / duration }),
    [built?.layerHeight, duration],
  );
  useEffect(() => () => material.dispose(), [material]);

  const outer = useRef<THREE.Group>(null);
  const nozzle = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const spag = useRef<THREE.Mesh>(null);
  const state = useRef({ progress: instant ? 1 : 0, done: false, fail: 0 as 0 | 1 | 2, failT: 0, showT: 0 });
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const park = useMemo(() => new THREE.Vector3(), []);

  // reset when the text changes
  useEffect(() => {
    state.current = { progress: instant ? 1 : 0, done: false, fail: 0, failT: 0, showT: 0 };
  }, [built, instant]);

  // spaghetti strands (only built when the easter egg fires)
  const spagGeo = useMemo(() => {
    if (!spaghetti) return null;
    const geos: THREE.BufferGeometry[] = [];
    for (let s = 0; s < 5; s++) {
      const pts: THREE.Vector3[] = [];
      let p = new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.55, (Math.random() - 0.5) * 0.2);
      for (let i = 0; i < 28; i++) {
        pts.push(p.clone());
        p = p.add(new THREE.Vector3((Math.random() - 0.5) * 0.5, -0.012 - Math.random() * 0.02, (Math.random() - 0.5) * 0.5));
        p.y = Math.max(0.02, p.y);
      }
      geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, 0.022, 5, false));
    }
    // merge manually (keeps deps small)
    const merged = new THREE.BufferGeometry();
    let total = 0;
    geos.forEach((g) => (total += g.attributes.position.count));
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
    const idx: number[] = [];
    let off = 0;
    geos.forEach((g) => {
      pos.set(g.attributes.position.array as Float32Array, off * 3);
      nor.set(g.attributes.normal.array as Float32Array, off * 3);
      const gi = g.index!.array;
      for (let i = 0; i < gi.length; i++) idx.push(gi[i] + off);
      off += g.attributes.position.count;
      g.dispose();
    });
    merged.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    merged.setIndex(idx);
    return merged;
  }, [spaghetti]);

  const scale = built ? fitWidth / built.width : 1;

  useFrame((_, rawDt) => {
    if (!built || !mesh.current) return;
    const dt = Math.min(rawDt, 1 / 20);
    const st = state.current;

    // ── advance the job
    if (playing && !st.done) {
      if (st.fail === 1) {
        // failure in progress: strands grow, nozzle stalls
        st.failT += dt;
        if (spag.current) {
          const g = spag.current.geometry;
          g.setDrawRange(0, Math.floor((g.index!.count * Math.min(1, st.failT / 0.9)) / 3) * 3);
          spag.current.visible = true;
        }
        if (st.failT > 1.5) { st.fail = 2; st.failT = 0; onFailure?.("recovered"); }
      } else {
        if (st.fail === 2 && spag.current) {
          // recovery: the strands are wiped away (shrink into the bed)
          st.failT += dt;
          const k = Math.max(0, 1 - st.failT / 0.5);
          spag.current.scale.setScalar(k);
          if (k === 0) spag.current.visible = false;
        }
        st.progress = Math.min(1, st.progress + dt / duration);
        if (spaghetti && st.fail === 0 && st.progress > 0.32) {
          st.fail = 1;
          st.failT = 0;
          if (spag.current) {
            built.track.at(st.progress, tmp);
            spag.current.position.set(tmp.x, 0, tmp.z);
          }
          onFailure?.("start");
        }
        if (st.progress >= 1) { st.done = true; onDone?.(); }
        machineAudio.tick(0.7);
      }
    }

    const p = st.progress;
    material.userData.uniforms.uProgress.value = p + (st.done ? 1 : 0); // after done → fully cooled
    mesh.current.geometry.setDrawRange(0, indexCountAt(built.segT, p));

    // ── nozzle follows the toolpath, then parks up and away
    if (nozzle.current) {
      built.track.at(p, tmp);
      if (st.fail === 1 && spag.current) tmp.y += 0.45; // lifted, stalled
      if (st.done) {
        park.set(built.width * 0.55, 1.4 / scale, -built.depth * 0.6);
        nozzle.current.position.lerp(park, 1 - Math.pow(0.02, dt));
      } else {
        nozzle.current.position.lerp(tmp, st.progress < 0.001 ? 1 : 1 - Math.pow(1e-6, dt));
      }
      nozzle.current.visible = showNozzle && !(instant && st.done && !showcase);
    }

    // ── showcase: stand the part up and turntable it
    if (outer.current) {
      if (showcase && st.done) {
        st.showT += dt;
        const k = Math.min(1, st.showT / 1.1);
        const e = 1 - Math.pow(1 - k, 3);
        outer.current.rotation.x = e * (Math.PI / 2 - 0.28);
        outer.current.rotation.y = Math.sin(st.showT * 0.8) * 0.5 * e;
        outer.current.position.y = e * 0.6;
      } else {
        outer.current.rotation.set(0, 0, 0);
        outer.current.position.y = 0;
      }
    }
  });

  if (!built) return null;
  const nozzleSize = 0.32 / scale;

  return (
    <group ref={outer}>
      <group scale={scale}>
        <mesh ref={mesh} geometry={built.geometry} material={material} castShadow receiveShadow />
        {spagGeo && (
          <mesh ref={spag} geometry={spagGeo} visible={false} position={[0, 0, 0]}>
            <meshStandardMaterial color="#EDE8DF" emissive="#FF5A1F" emissiveIntensity={0.6} roughness={0.5} />
          </mesh>
        )}
        {showNozzle && (
          <group ref={nozzle}>
            <Nozzle size={nozzleSize} heat={1} />
          </group>
        )}
      </group>
    </group>
  );
}
