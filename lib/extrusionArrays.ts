/**
 * Pure (DOM-free, three-free) conversion of toolpaths into filament-bead
 * vertex arrays. Runs inside the toolpath Web Worker; the main thread only
 * wraps the transferred buffers in a THREE.BufferGeometry.
 */
import type { ToolpathResult } from "./toolpath";

export const BEAD_SIDES = 6;

export interface ExtrusionArrays {
  pos: Float32Array;
  nor: Float32Array;
  aT: Float32Array;
  aKind: Float32Array;
  index: Uint32Array;
  /** print time at the END of each segment, ascending */
  segT: Float32Array;
  /** nozzle centreline: x, y, z, t per point */
  trackX: Float32Array;
  trackY: Float32Array;
  trackZ: Float32Array;
  trackT: Float32Array;
  /** per path: start time, kind (0 wall · 1 infill · 2 skin), layer */
  pathT0: Float32Array;
  pathKind: Uint8Array;
  pathLayer: Uint8Array;
  width: number;
  depth: number;
  layerHeight: number;
  layers: number;
}

export function buildExtrusionArrays(tp: ToolpathResult, beadScaleY = 1.05): ExtrusionArrays {
  const SIDES = BEAD_SIDES;
  const hw = tp.beadWidth / 2;
  const hh = (tp.layerHeight / 2) * beadScaleY;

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
  const trackX = new Float32Array(pointCount), trackY = new Float32Array(pointCount);
  const trackZ = new Float32Array(pointCount), trackT = new Float32Array(pointCount);
  const pathT0 = new Float32Array(tp.paths.length);
  const pathKind = new Uint8Array(tp.paths.length);
  const pathLayer = new Uint8Array(tp.paths.length);

  const cosS = Array.from({ length: SIDES }, (_, s) => Math.cos((s / SIDES) * Math.PI * 2));
  const sinS = Array.from({ length: SIDES }, (_, s) => Math.sin((s / SIDES) * Math.PI * 2));

  let v = 0, ii = 0, si = 0, ti = 0;
  tp.paths.forEach((p, pi) => {
    pathT0[pi] = p.ts[0] ?? 0;
    pathKind[pi] = p.kind;
    pathLayer[pi] = p.layer;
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
      const sx = -tz, sz = tx; // horizontal side vector
      for (let s = 0; s < SIDES; s++) {
        const c = cosS[s], sn = sinS[s];
        pos[v * 3] = x + sx * c * hw;
        pos[v * 3 + 1] = y + sn * hh;
        pos[v * 3 + 2] = z + sz * c * hw;
        let nx = (sx * c) / hw, ny = sn / hh, nz = (sz * c) / hw;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
        nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
        aT[v] = p.ts[k];
        aKind[v] = p.kind;
        v++;
      }
      trackX[ti] = x; trackY[ti] = y + hh; trackZ[ti] = z; trackT[ti] = p.ts[k];
      ti++;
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
  });

  return {
    pos, nor, aT, aKind, index, segT, trackX, trackY, trackZ, trackT, pathT0, pathKind, pathLayer,
    width: tp.width, depth: tp.depth, layerHeight: tp.layerHeight, layers: tp.layers,
  };
}

/** All transferable buffers (zero-copy postMessage). */
export function transferables(a: ExtrusionArrays): ArrayBuffer[] {
  return [a.pos, a.nor, a.aT, a.aKind, a.index, a.segT, a.trackX, a.trackY, a.trackZ, a.trackT, a.pathT0, a.pathKind, a.pathLayer]
    .map((x) => x.buffer as ArrayBuffer);
}
