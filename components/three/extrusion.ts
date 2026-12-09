/**
 * Turns toolpath buffers (built in the worker, see lib/extrusionArrays.ts) into
 * renderable filament:
 *  - geometryFromArrays(): wraps the transferred buffers in a BufferGeometry.
 *    Indices are in print order, so `setDrawRange` grows the print with zero
 *    per-frame uploads.
 *  - createExtrusionMaterial(): MeshStandardMaterial patched with GLSL for
 *    the reveal (discard beyond uProgress) and the hot-orange → bone cool-down.
 *    Cooling is TIME based: `uTail` chases `uProgress` with a ~0.6 s lag, so
 *    filament cools the same way whether it's printed by a timer or by a scroll
 *    scrub — and it keeps cooling when the visitor stops scrolling.
 *  - NozzleTrack: where the nozzle is at print time t.
 */
import * as THREE from "three";
import { BEAD_SIDES, type ExtrusionArrays } from "@/lib/extrusionArrays";

export function geometryFromArrays(a: ExtrusionArrays) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(a.pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(a.nor, 3));
  geometry.setAttribute("aT", new THREE.BufferAttribute(a.aT, 1));
  geometry.setAttribute("aKind", new THREE.BufferAttribute(a.aKind, 1));
  geometry.setIndex(new THREE.BufferAttribute(a.index, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

/** Number of indices to draw so every segment finished before `t` is visible (+1 in-progress). */
export function indexCountAt(segT: Float32Array, t: number) {
  if (t <= 0) return 0;
  let lo = 0, hi = segT.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segT[mid] <= t) lo = mid + 1; else hi = mid;
  }
  return Math.min(segT.length, lo + 1) * BEAD_SIDES * 6;
}

/** Index of the last element of a sorted array that is <= t. */
export function floorIndex(arr: Float32Array, t: number) {
  let lo = 0, hi = arr.length - 1;
  if (hi < 0 || t < arr[0]) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid] <= t) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** Where is the nozzle at print time t? Travel moves interpolate between path ends. */
export class NozzleTrack {
  constructor(public x: Float32Array, public y: Float32Array, public z: Float32Array, public t: Float32Array) {}
  at(t: number, out: THREE.Vector3) {
    const T = this.t;
    if (T.length === 0) return out.set(0, 0, 0);
    if (t <= T[0]) return out.set(this.x[0], this.y[0], this.z[0]);
    const last = T.length - 1;
    if (t >= T[last]) return out.set(this.x[last], this.y[last], this.z[last]);
    let lo = 0, hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (T[mid] <= t) lo = mid; else hi = mid;
    }
    const f = (t - T[lo]) / (T[hi] - T[lo] || 1e-9);
    return out.set(
      this.x[lo] + (this.x[hi] - this.x[lo]) * f,
      this.y[lo] + (this.y[hi] - this.y[lo]) * f,
      this.z[lo] + (this.z[hi] - this.z[lo]) * f,
    );
  }
}

/* ───────────────────────── GLSL: reveal + cool-down ramp ───────────────────────── */

export interface ExtrusionUniforms {
  uProgress: { value: number };
  /** cooling front: lags uProgress by ~0.6 s of real time */
  uTail: { value: number };
  uHot: { value: THREE.Color };
  uCold: { value: THREE.Color };
  uInfill: { value: THREE.Color };
  uLayerFreq: { value: number };
}

export function createExtrusionMaterial(opts: {
  cold?: string;
  infill?: string;
  layerHeight: number;
}): THREE.MeshStandardMaterial & { userData: { uniforms: ExtrusionUniforms } } {
  const uniforms: ExtrusionUniforms = {
    uProgress: { value: 0 },
    uTail: { value: 0 },
    uHot: { value: new THREE.Color("#FF5A1F") },
    uCold: { value: new THREE.Color(opts.cold ?? "#EDE8DF") },
    uInfill: { value: new THREE.Color(opts.infill ?? "#CFC8BC") },
    uLayerFreq: { value: Math.PI / opts.layerHeight },
  };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.0, color: "#ffffff" });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         attribute float aT;
         attribute float aKind;
         varying float vT;
         varying float vKind;
         varying vec3 vWorldPos;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vT = aT;
         vKind = aKind;
         vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uProgress;
         uniform float uTail;
         uniform vec3 uHot;
         uniform vec3 uCold;
         uniform vec3 uInfill;
         uniform float uLayerFreq;
         varying float vT;
         varying float vKind;
         varying vec3 vWorldPos;
         float heatOf(){
           float span = uProgress - uTail;
           if (span < 1e-5) return 0.0;
           return smoothstep(uTail, uProgress, vT);
         }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         if (vT > uProgress) discard;
         float heat = heatOf();
         vec3 cold = mix(uCold, uInfill, step(0.5, vKind) * step(vKind, 1.5));
         // micro layer-line sheen: tiny ridges catch grazing light
         float ridge = 0.94 + 0.06 * abs(sin(vWorldPos.y * uLayerFreq * 6.0));
         diffuseColor.rgb = mix(cold * ridge, uHot, heat * 0.85);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         float h2 = heatOf();
         totalEmissiveRadiance += uHot * (h2 * h2) * 2.4;`,
      );
  };
  mat.userData.uniforms = uniforms;
  mat.customProgramCacheKey = () => "extrusion-v2";
  return mat as THREE.MeshStandardMaterial & { userData: { uniforms: ExtrusionUniforms } };
}
