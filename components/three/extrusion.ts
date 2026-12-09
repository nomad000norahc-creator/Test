/**
 * Turns toolpaths into renderable filament:
 *  - buildExtrusionGeometry(): one merged BufferGeometry of elliptical beads
 *    (tubes) whose vertices carry `aT` (print time) + `aKind`. Indices are in
 *    print order, so `setDrawRange` grows the print with zero per-frame uploads.
 *  - createExtrusionMaterial(): MeshStandardMaterial patched with GLSL for
 *    the reveal (discard beyond uProgress), the hot-orange → bone cool-down ramp,
 *    and a faint layer-line sheen. Lit by real lights → real layer lines.
 *  - NozzleTrack: CPU lookup of where the nozzle is at time t (for the 3D nozzle).
 */
import * as THREE from "three";
import type { ToolpathResult } from "@/lib/toolpath";

const SIDES = 6;

export interface ExtrusionBuild {
  geometry: THREE.BufferGeometry;
  /** print time at the END of each segment, ascending */
  segT: Float32Array;
  track: NozzleTrack;
}

export function buildExtrusionGeometry(tp: ToolpathResult, opts: { beadScaleY?: number } = {}): ExtrusionBuild {
  const hw = tp.beadWidth / 2;
  const hh = (tp.layerHeight / 2) * (opts.beadScaleY ?? 1.05);

  let pointCount = 0;
  let segCount = 0;
  for (const p of tp.paths) {
    const n = p.pts.length / 3;
    pointCount += n;
    segCount += n - 1;
  }

  const pos = new Float32Array(pointCount * SIDES * 3);
  const nor = new Float32Array(pointCount * SIDES * 3);
  const aT = new Float32Array(pointCount * SIDES);
  const aKind = new Float32Array(pointCount * SIDES);
  const index = new Uint32Array(segCount * SIDES * 6);
  const segT = new Float32Array(segCount);

  const trackX: number[] = [], trackY: number[] = [], trackZ: number[] = [], trackT: number[] = [];

  let v = 0, ii = 0, si = 0;
  const cosS = Array.from({ length: SIDES }, (_, s) => Math.cos((s / SIDES) * Math.PI * 2));
  const sinS = Array.from({ length: SIDES }, (_, s) => Math.sin((s / SIDES) * Math.PI * 2));

  for (const p of tp.paths) {
    const n = p.pts.length / 3;
    const base = v;
    const closed =
      n > 2 &&
      Math.abs(p.pts[0] - p.pts[(n - 1) * 3]) < 1e-6 &&
      Math.abs(p.pts[2] - p.pts[(n - 1) * 3 + 2]) < 1e-6;
    for (let k = 0; k < n; k++) {
      const x = p.pts[k * 3], y = p.pts[k * 3 + 1], z = p.pts[k * 3 + 2];
      // averaged tangent on the XZ plane
      let k0 = k - 1, k1 = k + 1;
      if (closed) { if (k0 < 0) k0 = n - 2; if (k1 >= n) k1 = 1; }
      k0 = Math.max(0, k0); k1 = Math.min(n - 1, k1);
      let tx = p.pts[k1 * 3] - p.pts[k0 * 3];
      let tz = p.pts[k1 * 3 + 2] - p.pts[k0 * 3 + 2];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl; tz /= tl;
      const sx = -tz, sz = tx; // side vector (horizontal)
      for (let s = 0; s < SIDES; s++) {
        const c = cosS[s], sn = sinS[s];
        pos[v * 3] = x + sx * c * hw;
        pos[v * 3 + 1] = y + sn * hh;
        pos[v * 3 + 2] = z + sz * c * hw;
        let nx = sx * c / hw, ny = sn / hh, nz = sz * c / hw;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
        aT[v] = p.ts[k];
        aKind[v] = p.kind;
        v++;
      }
      trackX.push(x); trackY.push(y + hh); trackZ.push(z); trackT.push(p.ts[k]);
    }
    for (let k = 0; k < n - 1; k++) {
      const r0 = base + k * SIDES, r1 = base + (k + 1) * SIDES;
      for (let s = 0; s < SIDES; s++) {
        const s1 = (s + 1) % SIDES;
        index[ii++] = r0 + s; index[ii++] = r1 + s; index[ii++] = r0 + s1;
        index[ii++] = r0 + s1; index[ii++] = r1 + s; index[ii++] = r1 + s1;
      }
      segT[si++] = p.ts[k + 1];
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute("aT", new THREE.BufferAttribute(aT, 1));
  geometry.setAttribute("aKind", new THREE.BufferAttribute(aKind, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();

  return {
    geometry,
    segT,
    track: new NozzleTrack(
      Float32Array.from(trackX), Float32Array.from(trackY), Float32Array.from(trackZ), Float32Array.from(trackT),
    ),
  };
}

/** Number of indices to draw so every segment finished before `t` is visible (+1 in-progress). */
export function indexCountAt(segT: Float32Array, t: number) {
  let lo = 0, hi = segT.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (segT[mid] <= t) lo = mid + 1; else hi = mid;
  }
  return Math.min(segT.length, lo + 1) * SIDES * 6;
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
  /** cool-down window expressed in normalised print time (≈ 600ms / job duration) */
  uCool: { value: number };
  uHot: { value: THREE.Color };
  uCold: { value: THREE.Color };
  uInfill: { value: THREE.Color };
  uLayerFreq: { value: number };
}

export function createExtrusionMaterial(opts: {
  cold?: string;
  infill?: string;
  coolWindow?: number;
  layerHeight: number;
}): THREE.MeshStandardMaterial & { userData: { uniforms: ExtrusionUniforms } } {
  const uniforms: ExtrusionUniforms = {
    uProgress: { value: 0 },
    uCool: { value: opts.coolWindow ?? 0.08 },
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
         uniform float uCool;
         uniform vec3 uHot;
         uniform vec3 uCold;
         uniform vec3 uInfill;
         uniform float uLayerFreq;
         varying float vT;
         varying float vKind;
         varying vec3 vWorldPos;
         float heatOf(){ return 1.0 - smoothstep(0.0, uCool, uProgress - vT); }`,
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
  // distinct program cache per patched material
  mat.customProgramCacheKey = () => "extrusion-v1";
  return mat as THREE.MeshStandardMaterial & { userData: { uniforms: ExtrusionUniforms } };
}
