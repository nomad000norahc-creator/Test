"use client";
/**
 * PrintedText — prints any string as real extruded filament, live.
 * Used by the Hero (brand name, SCROLL-driven) and "Print Your Word" (timer).
 *
 * Order per layer: outer wall → inner wall → gyroid infill (or ±45° skin on
 * bottom / top layers). Fresh filament glows orange then cools to bone white.
 *
 * Progress sources:
 *   target()  → a function returning the desired progress 0..1 (e.g. scroll).
 *               The print follows it with critically-damped smoothing, so the
 *               nozzle never teleports and scrolling back un-prints in reverse.
 *   playing   → otherwise, a timer advances progress over `duration` seconds.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildTextPrint } from "@/lib/buildPrint";
import type { ExtrusionArrays } from "@/lib/extrusionArrays";
import { createExtrusionMaterial, floorIndex, geometryFromArrays, indexCountAt, NozzleTrack } from "./extrusion";
import { Nozzle } from "./Nozzle";
import { machineAudio } from "@/lib/audio";

export const DISPLAY_FONT = '"Unbounded Variable", "Vazirmatn Variable", system-ui, sans-serif';
const KIND_NAMES = ["WALL", "INFILL", "SKIN"];

export interface PrintedTextProps {
  text: string;
  /** seconds for the whole job (timer mode) */
  duration?: number;
  /** timer mode: start / hold */
  playing?: boolean;
  /** scroll mode: desired progress 0..1, read every frame */
  target?: () => number;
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
  /** live "LAYER 3/8 · INFILL · 37%" readout, written imperatively */
  readout?: React.RefObject<HTMLElement | null>;
  onBuilt?: () => void;
  onDone?: () => void;
  onFailure?: (phase: "start" | "recovered") => void;
}

interface Built {
  geometry: THREE.BufferGeometry;
  arrays: ExtrusionArrays;
  track: NozzleTrack;
}

export function PrintedText({
  text,
  duration = 6,
  playing = true,
  target,
  instant = false,
  fitWidth = 8,
  quality = "high",
  rtl = false,
  spaghetti = false,
  showcase = false,
  showNozzle = true,
  readout,
  onBuilt,
  onDone,
  onFailure,
}: PrintedTextProps) {
  const [built, setBuilt] = useState<Built | null>(null);

  // ── Slice the text in the worker once the display font is ready.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try { await document.fonts.load(`900 64px ${DISPLAY_FONT}`, text); } catch { /* use fallback */ }
      if (cancelled) return;
      // longer strings get a coarser grid so geometry stays bounded
      const len = Math.max(1, text.length);
      const baseCells = quality === "high" ? 64 : 40;
      const cellsTall = Math.round(Math.max(26, Math.min(baseCells, (baseCells * 12) / Math.max(len, 6))));
      const arrays = await buildTextPrint({
        text,
        fontFamily: DISPLAY_FONT,
        cellsTall,
        layers: quality === "high" ? 8 : 6,
        lineWidth: cellsTall / 26,
        infillPeriod: cellsTall / 5.2,
        layerCells: cellsTall / 52,
        scale: 1 / cellsTall,
        rtl,
      });
      if (cancelled) return;
      setBuilt({
        geometry: geometryFromArrays(arrays),
        arrays,
        track: new NozzleTrack(arrays.trackX, arrays.trackY, arrays.trackZ, arrays.trackT),
      });
    })();
    return () => { cancelled = true; };
  }, [text, quality, rtl]);

  useEffect(() => () => built?.geometry.dispose(), [built]);
  useEffect(() => { if (built) onBuilt?.(); }, [built]); // eslint-disable-line react-hooks/exhaustive-deps

  const material = useMemo(
    () => createExtrusionMaterial({ layerHeight: built?.arrays.layerHeight ?? 0.02 }),
    [built?.arrays.layerHeight],
  );
  useEffect(() => () => material.dispose(), [material]);

  const outer = useRef<THREE.Group>(null);
  const nozzle = useRef<THREE.Group>(null);
  const mesh = useRef<THREE.Mesh>(null);
  const spag = useRef<THREE.Mesh>(null);
  const st = useRef({ p: 0, tail: 0, timer: 0, done: false, fail: 0 as 0 | 1 | 2, failT: 0, showT: 0, lastText: "" });
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const park = useMemo(() => new THREE.Vector3(), []);

  // reset when the geometry changes
  useEffect(() => {
    const p = instant ? 1 : 0;
    st.current = { p, tail: p, timer: p, done: false, fail: 0, failT: 0, showT: 0, lastText: "" };
  }, [built, instant]);

  // spaghetti strands (only built when the easter egg is armed)
  const spagGeo = useMemo(() => (spaghetti ? makeSpaghetti() : null), [spaghetti]);
  useEffect(() => () => spagGeo?.dispose(), [spagGeo]);

  const scale = built ? fitWidth / built.arrays.width : 1;

  useFrame((_, rawDt) => {
    if (!built || !mesh.current) return;
    const dt = Math.min(rawDt, 1 / 20);
    const s = st.current;
    const a = built.arrays;

    // ── 1. where should the print be?
    let goal: number;
    if (instant) goal = 1;
    else if (target) goal = THREE.MathUtils.clamp(target(), 0, 1);
    else {
      if (playing) s.timer = Math.min(1, s.timer + dt / duration);
      goal = s.timer;
    }

    // ── 2. spaghetti failure: freeze, sprout strands, recover
    if (s.fail === 1) {
      s.failT += dt;
      if (spag.current) {
        const g = spag.current.geometry;
        g.setDrawRange(0, Math.floor((g.index!.count * Math.min(1, s.failT / 0.9)) / 3) * 3);
        spag.current.visible = true;
        spag.current.scale.setScalar(1);
      }
      if (s.failT > 1.6) { s.fail = 2; s.failT = 0; onFailure?.("recovered"); }
    } else {
      if (s.fail === 2 && spag.current?.visible) {
        s.failT += dt;
        const k = Math.max(0, 1 - s.failT / 0.5);
        spag.current.scale.setScalar(k);
        if (k === 0) spag.current.visible = false;
      }
      // critically damped follow: smooth but never more than a few frames behind
      const prev = s.p;
      s.p = instant ? 1 : THREE.MathUtils.damp(s.p, goal, target ? 9 : 30, dt);
      if (Math.abs(s.p - goal) < 1e-4) s.p = goal;
      if (spaghetti && s.fail === 0 && prev < 0.32 && s.p >= 0.32) {
        s.fail = 1;
        s.failT = 0;
        if (spag.current) { built.track.at(s.p, tmp); spag.current.position.set(tmp.x, 0, tmp.z); }
        onFailure?.("start");
      }
      if (Math.abs(s.p - prev) > 1e-4) machineAudio.tick(Math.min(1, Math.abs(s.p - prev) * 200));
    }

    // ── 3. cooling front chases the nozzle with ~0.6 s lag (real time)
    s.tail = Math.min(s.p, THREE.MathUtils.damp(s.tail, s.p, 3.2, dt));
    const u = material.userData.uniforms;
    u.uProgress.value = s.p;
    u.uTail.value = s.tail;
    mesh.current.geometry.setDrawRange(0, indexCountAt(a.segT, s.p));

    const finished = s.p >= 0.999;
    if (finished && !s.done) { s.done = true; onDone?.(); }
    if (!finished && s.done) s.done = false;

    // ── 4. live readout
    if (readout?.current) {
      const pi = floorIndex(a.pathT0, s.p);
      const layer = s.p <= 0 ? 0 : a.pathLayer[pi] + 1;
      const label = finished
        ? `LAYER ${a.layers}/${a.layers} · DONE · 100%`
        : `LAYER ${layer}/${a.layers} · ${s.fail === 1 ? "FAULT" : KIND_NAMES[a.pathKind[pi]] ?? "WALL"} · ${Math.round(s.p * 100)}%`;
      if (label !== s.lastText) { readout.current.textContent = label; s.lastText = label; }
    }

    // ── 5. nozzle follows the toolpath, then parks up and away
    if (nozzle.current) {
      built.track.at(s.p, tmp);
      if (s.fail === 1) tmp.y += 0.45; // lifted, stalled
      if (finished) {
        park.set(a.width * 0.4, 0.9 / scale, -a.depth * 0.5);
        nozzle.current.position.lerp(park, 1 - Math.pow(0.03, dt));
      } else if (s.p <= 0.0005) {
        // waiting above the first point of the job, gently hovering
        park.set(tmp.x, tmp.y + 0.35 + Math.sin(performance.now() / 400) * 0.03, tmp.z);
        nozzle.current.position.lerp(park, 1 - Math.pow(0.001, dt));
      } else {
        nozzle.current.position.lerp(tmp, 1 - Math.pow(1e-7, dt));
      }
      nozzle.current.visible = showNozzle && !(instant && !showcase);
    }

    // ── 6. showcase: stand the part up and turntable it
    if (outer.current) {
      if (showcase && finished) {
        s.showT += dt;
        const k = Math.min(1, s.showT / 1.1);
        const e = 1 - Math.pow(1 - k, 3);
        outer.current.rotation.x = e * (Math.PI / 2 - 0.28);
        outer.current.rotation.y = Math.sin(s.showT * 0.8) * 0.5 * e;
        outer.current.position.y = e * 0.6;
      } else {
        s.showT = 0;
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
        <mesh ref={mesh} geometry={built.geometry} material={material} frustumCulled={false} />
        {spagGeo && (
          <mesh ref={spag} geometry={spagGeo} visible={false}>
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

/** A handful of curly, sagging strands — the classic "spaghetti" print failure. */
function makeSpaghetti() {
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
}
