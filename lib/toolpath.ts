/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  TOOLPATH GENERATOR — a tiny real slicer for text.
 *
 *  text ──► raster mask ──► signed distance field (exact EDT)
 *        ──► marching squares @ iso offsets  = perimeter walls (outer first)
 *        ──► gyroid field contours ∩ interior = infill (shifts every layer, like real gyroid)
 *        ──► ±45° raster lines ∩ interior     = bottom / top skin
 *
 *  Output is an ordered list of polylines on the XZ plane (Y = layer height),
 *  each point stamped with a normalised print time `t` (0..1) so a shader can
 *  reveal + cool the filament exactly in machine order.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type PathKind = 0 | 1 | 2; // 0 wall · 1 infill · 2 skin

export interface ToolPath {
  kind: PathKind;
  layer: number;
  /** xyz triples in world units */
  pts: number[];
  /** per-point print time 0..1 */
  ts: number[];
}

export interface ToolpathResult {
  paths: ToolPath[];
  width: number; // world units (x extent)
  depth: number; // world units (z extent)
  height: number; // total print height
  beadWidth: number;
  layerHeight: number;
  layers: number;
}

export interface ToolpathOptions {
  text: string;
  /** CSS font shorthand family list, e.g. '"Unbounded Variable", sans-serif' */
  fontFamily: string;
  fontWeight?: number;
  /** Raster resolution: glyph cap height in grid cells. Lower = lighter geometry (mobile). */
  cellsTall?: number;
  layers?: number;
  /** Bead (nozzle line) width in grid cells. */
  lineWidth?: number;
  /** Gyroid period in grid cells. */
  infillPeriod?: number;
  /** World units per grid cell. */
  scale?: number;
  /** Layer height in grid cells. */
  layerCells?: number;
  rtl?: boolean;
}

/* ───────────────────────── Distance transform (Felzenszwalb) ───────────────────────── */

const INF = 1e20;
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Squared euclidean distance to the nearest `true` cell. */
function edt2d(mask: Uint8Array, w: number, h: number): Float64Array {
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = mask[i] ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x];
  }
  return grid;
}

/* ───────────────────────── Marching squares with exact linking ───────────────────────── */

/**
 * Contours `field` at `iso`. Segment endpoints are identified by the grid EDGE
 * they lie on, so linking into polylines is exact (no float hashing).
 * Returns polylines in grid coordinates [x0,y0,x1,y1,...].
 */
export function marchingSquares(field: Float32Array, w: number, h: number, iso: number): number[][] {
  // edge id: horizontal edge (i,j)-(i+1,j) = (j*w+i)*2 ; vertical (i,j)-(i,j+1) = (j*w+i)*2+1
  const segA: number[] = [];
  const segB: number[] = [];
  const at = (i: number, j: number) => field[j * w + i];
  for (let j = 0; j < h - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      const idx = (a < iso ? 8 : 0) | (b < iso ? 4 : 0) | (c < iso ? 2 : 0) | (d < iso ? 1 : 0);
      if (idx === 0 || idx === 15) continue;
      const T = (j * w + i) * 2, B = ((j + 1) * w + i) * 2, L = (j * w + i) * 2 + 1, R = (j * w + i + 1) * 2 + 1;
      const add = (p: number, q: number) => { segA.push(p); segB.push(q); };
      switch (idx) {
        case 1: case 14: add(L, B); break;
        case 2: case 13: add(B, R); break;
        case 3: case 12: add(L, R); break;
        case 4: case 11: add(T, R); break;
        case 6: case 9: add(T, B); break;
        case 7: case 8: add(L, T); break;
        case 5: add(L, T); add(B, R); break;
        case 10: add(T, R); add(L, B); break;
      }
    }
  }
  // adjacency: edge id → up to 2 segment indices
  const adj = new Map<number, number[]>();
  for (let s = 0; s < segA.length; s++) {
    for (const e of [segA[s], segB[s]]) {
      const l = adj.get(e);
      if (l) l.push(s); else adj.set(e, [s]);
    }
  }
  const edgePoint = (e: number): [number, number] => {
    const vert = e & 1;
    const cell = e >> 1;
    const i = cell % w, j = (cell / w) | 0;
    if (!vert) {
      const v0 = at(i, j), v1 = at(i + 1, j);
      const t = (iso - v0) / (v1 - v0 || 1e-9);
      return [i + t, j];
    }
    const v0 = at(i, j), v1 = at(i, j + 1);
    const t = (iso - v0) / (v1 - v0 || 1e-9);
    return [i, j + t];
  };
  const used = new Uint8Array(segA.length);
  const lines: number[][] = [];
  const next = (edge: number, from: number) => {
    const l = adj.get(edge)!;
    for (const s of l) if (s !== from && !used[s]) return s;
    return -1;
  };
  for (let s0 = 0; s0 < segA.length; s0++) {
    if (used[s0]) continue;
    used[s0] = 1;
    const chain = [segA[s0], segB[s0]];
    // forward
    let cur = s0, e = segB[s0];
    for (;;) {
      const n = next(e, cur);
      if (n < 0) break;
      used[n] = 1;
      e = segA[n] === e ? segB[n] : segA[n];
      chain.push(e);
      cur = n;
    }
    // backward
    cur = s0; e = segA[s0];
    for (;;) {
      const n = next(e, cur);
      if (n < 0) break;
      used[n] = 1;
      e = segA[n] === e ? segB[n] : segA[n];
      chain.unshift(e);
      cur = n;
    }
    const pts: number[] = [];
    for (const ce of chain) { const p = edgePoint(ce); pts.push(p[0], p[1]); }
    lines.push(pts);
  }
  return lines;
}

/* ───────────────────────── Polyline helpers ───────────────────────── */

/** Ramer–Douglas–Peucker simplification on flat [x,y,...] arrays. */
export function simplify(pts: number[], eps: number): number[] {
  const n = pts.length / 2;
  if (n < 3) return pts;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const ax = pts[s * 2], ay = pts[s * 2 + 1], bx = pts[e * 2], by = pts[e * 2 + 1];
    const dx = bx - ax, dy = by - ay;
    const len = Math.hypot(dx, dy) || 1e-9;
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs((pts[i * 2] - ax) * dy - (pts[i * 2 + 1] - ay) * dx) / len;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out;
}

function polyLength(p: number[]) {
  let L = 0;
  for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return L;
}

/** Bilinear sample of a scalar grid. */
function sample(f: Float32Array, w: number, h: number, x: number, y: number) {
  x = Math.max(0, Math.min(w - 1.001, x));
  y = Math.max(0, Math.min(h - 1.001, y));
  const i = x | 0, j = y | 0, fx = x - i, fy = y - j;
  const a = f[j * w + i], b = f[j * w + i + 1], c = f[(j + 1) * w + i], d = f[(j + 1) * w + i + 1];
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

/** Keep only the runs of a polyline where `sdf < limit`. */
function clipToRegion(pts: number[], sdf: Float32Array, w: number, h: number, limit: number): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  for (let i = 0; i < pts.length; i += 2) {
    const inside = sample(sdf, w, h, pts[i], pts[i + 1]) < limit;
    if (inside) cur.push(pts[i], pts[i + 1]);
    else if (cur.length) { if (cur.length >= 4) out.push(cur); cur = []; }
  }
  if (cur.length >= 4) out.push(cur);
  return out;
}

/* ───────────────────────── Main entry ───────────────────────── */

/** Rasterised glyph coverage, the only step that needs the DOM (canvas + loaded fonts). */
export interface TextMask {
  alpha: Float32Array;
  w: number;
  h: number;
}

export type MaskParams = Required<Omit<ToolpathOptions, "text" | "fontFamily" | "fontWeight" | "rtl">>;

export function resolveParams(opts: ToolpathOptions): MaskParams {
  return {
    cellsTall: opts.cellsTall ?? 64,
    layers: opts.layers ?? 8,
    lineWidth: opts.lineWidth ?? 2.2,
    infillPeriod: opts.infillPeriod ?? 11,
    scale: opts.scale ?? 0.05,
    layerCells: opts.layerCells ?? 1.1,
  };
}

/** 1 ── rasterise the text straight at grid resolution (1 px = 1 cell). Main thread only. */
export function rasterizeText(opts: ToolpathOptions): TextMask {
  const { text, fontFamily, fontWeight = 900, rtl = false } = opts;
  const { cellsTall, lineWidth } = resolveParams(opts);
  const fontPx = cellsTall * 1.36; // cap height ≈ 0.73 em for wide grotesks
  const font = `${fontWeight} ${fontPx}px ${fontFamily}`;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font;
  const tw = Math.ceil(measure.measureText(text).width);
  const pad = Math.ceil(lineWidth * 3) + 2;
  const w = Math.max(8, tw + pad * 2);
  const h = Math.ceil(fontPx * 1.25) + pad * 2;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.font = font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  if (rtl) ctx.direction = "rtl";
  ctx.fillText(text, w / 2, h / 2 + fontPx * 0.04);
  const img = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = img[i * 4 + 3] / 255;
  return { alpha, w, h };
}

/** Convenience: full pipeline on the calling thread. */
export function generateTextToolpath(opts: ToolpathOptions): ToolpathResult {
  return toolpathFromMask(rasterizeText(opts), resolveParams(opts));
}

/**
 * 2..4 ── pure computation (no DOM): runs inside the Web Worker.
 */
export function toolpathFromMask(mask: TextMask, params: MaskParams): ToolpathResult {
  const { alpha, w, h } = mask;
  const { layers, lineWidth, infillPeriod, scale, layerCells } = params;

  // 2 ── signed distance field (negative inside), sub-cell accurate thanks to AA alpha
  const inside = new Uint8Array(w * h);
  const outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    inside[i] = alpha[i] >= 0.5 ? 1 : 0;
    outside[i] = 1 - inside[i];
  }
  const dToOut = edt2d(outside, w, h);
  const dToIn = edt2d(inside, w, h);
  const sdf = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    sdf[i] = inside[i] ? -(Math.sqrt(dToOut[i]) - 0.5) : Math.sqrt(dToIn[i]) - 0.5;
    // refine the boundary band with antialiasing coverage
    if (Math.abs(sdf[i]) < 1) sdf[i] = 0.5 - alpha[i];
  }

  // grid → world
  const cx = w / 2, cy = h / 2;
  const toWorld = (gx: number, gy: number, layer: number, out: number[]) => {
    out.push((gx - cx) * scale, (layer + 0.5) * layerCells * scale, (gy - cy) * scale);
  };

  const raw: { kind: PathKind; layer: number; pts: number[] }[] = [];
  const wallCount = 2;
  const skinLayers = new Set([0, layers - 2, layers - 1]);
  const interiorLimit = -(wallCount + 0.15) * lineWidth;

  // Pre-compute walls (identical on every layer — real slicers do the same for prisms)
  const walls: number[][][] = [];
  for (let k = 0; k < wallCount; k++) {
    const iso = -(k + 0.5) * lineWidth;
    walls.push(
      marchingSquares(sdf, w, h, iso)
        .map((l) => simplify(l, 0.3))
        .filter((l) => polyLength(l) > lineWidth * 2),
    );
  }

  // Precompute skin raster runs for both diagonal directions
  const skinRuns = (dir: 1 | -1): number[][] => {
    const runs: number[][] = [];
    const spacing = lineWidth * 1.05;
    // lines x - dir*y = c
    const cMin = dir > 0 ? -h : 0;
    const cMax = dir > 0 ? w : w + h;
    let flip = false;
    for (let c = cMin; c <= cMax; c += spacing) {
      const linePts: number[] = [];
      for (let y = 0; y <= h - 1; y += 0.5) {
        const x = c + dir * y;
        if (x < 0 || x > w - 1) continue;
        linePts.push(x, y);
      }
      if (linePts.length < 4) continue;
      const clipped = clipToRegion(linePts, sdf, w, h, interiorLimit + lineWidth * 0.5)
        .map((r) => [r[0], r[1], r[r.length - 2], r[r.length - 1]]);
      if (flip) clipped.reverse().forEach((r) => runs.push([r[2], r[3], r[0], r[1]]));
      else clipped.forEach((r) => runs.push(r));
      flip = !flip;
    }
    return runs;
  };
  const skinA = skinRuns(1);
  const skinB = skinRuns(-1);

  // Gyroid infill contour field (re-evaluated per layer: z shifts the pattern)
  const g = new Float32Array(w * h);
  const s = (Math.PI * 2) / infillPeriod;

  for (let layer = 0; layer < layers; layer++) {
    // outer wall first, then inner walls
    for (let k = 0; k < wallCount; k++) {
      for (const l of walls[k]) raw.push({ kind: 0, layer, pts: l });
    }
    if (skinLayers.has(layer)) {
      for (const r of layer % 2 ? skinB : skinA) raw.push({ kind: 2, layer, pts: r });
    } else {
      const zz = layer * layerCells * s * 1.6;
      const sz = Math.sin(zz), cz = Math.cos(zz);
      for (let j = 0; j < h; j++) {
        const sy = Math.sin(j * s), cyv = Math.cos(j * s);
        for (let i = 0; i < w; i++) {
          g[j * w + i] = Math.sin(i * s) * cyv + sy * cz + sz * Math.cos(i * s);
        }
      }
      const lines = marchingSquares(g, w, h, 0);
      for (const l of lines) {
        for (const clipped of clipToRegion(l, sdf, w, h, interiorLimit)) {
          const simp = simplify(clipped, 0.35);
          if (polyLength(simp) > lineWidth) raw.push({ kind: 1, layer, pts: simp });
        }
      }
    }
  }

  // 3 ── stamp print time by cumulative extrusion length (+ travel cost)
  const travelCost = lineWidth * 1.5;
  let total = 0;
  const lens = raw.map((r) => polyLength(r.pts));
  for (const L of lens) total += L + travelCost;

  const paths: ToolPath[] = [];
  let acc = 0;
  raw.forEach((r, idx) => {
    acc += travelCost;
    const pts: number[] = [];
    const ts: number[] = [];
    let local = 0;
    for (let i = 0; i < r.pts.length; i += 2) {
      if (i > 0) local += Math.hypot(r.pts[i] - r.pts[i - 2], r.pts[i + 1] - r.pts[i - 1]);
      toWorld(r.pts[i], r.pts[i + 1], r.layer, pts);
      ts.push((acc + local) / total);
    }
    acc += lens[idx];
    paths.push({ kind: r.kind, layer: r.layer, pts, ts });
  });

  return {
    paths,
    width: w * scale,
    depth: h * scale,
    height: layers * layerCells * scale,
    beadWidth: lineWidth * scale * 0.95,
    layerHeight: layerCells * scale,
    layers,
  };
}
