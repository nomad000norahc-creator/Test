/**
 * Minimal, dependency-free STL reader (binary + ASCII) and a real planar slicer.
 * Everything runs locally in the browser: uploaded files never leave the device.
 */
import * as THREE from "three";

export interface StlInfo {
  geometry: THREE.BufferGeometry; // normalised for display (sits on bed, ~1 unit)
  triangles: number;
  /** original dimensions in file units (assumed mm) */
  size: { x: number; y: number; z: number };
  volumeCm3: number;
}

export function parseStl(buf: ArrayBuffer): StlInfo {
  const dv = new DataView(buf);
  let positions: Float32Array;
  const isBinary = buf.byteLength >= 84 && 84 + dv.getUint32(80, true) * 50 === buf.byteLength;
  if (isBinary) {
    const n = dv.getUint32(80, true);
    positions = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12; // skip normal
      for (let k = 0; k < 9; k++) positions[i * 9 + k] = dv.getFloat32(o + k * 4, true);
    }
  } else {
    const text = new TextDecoder().decode(buf);
    const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
    const out: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) out.push(+m[1], +m[2], +m[3]);
    if (out.length < 9) throw new Error("No triangles found — is this an STL file?");
    positions = new Float32Array(out.length - (out.length % 9));
    positions.set(out.slice(0, positions.length));
  }

  // STL is Z-up; three.js is Y-up → swap (x, y, z) → (x, z, -y)
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1], z = positions[i + 2];
    positions[i + 1] = z;
    positions[i + 2] = -y;
  }

  // signed tetrahedron volume
  let vol = 0;
  for (let i = 0; i < positions.length; i += 9) {
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.computeBoundingBox();
  const s = new THREE.Vector3();
  g.boundingBox!.getSize(s);
  const size = { x: s.x, y: s.z, z: s.y };

  // normalise for display
  const b = g.boundingBox!;
  const k = 1 / Math.max(s.x, s.y, s.z || 1);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(k, k, k);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();

  return { geometry: g, triangles: positions.length / 9, size, volumeCm3: Math.abs(vol) / 1000 };
}

/**
 * Intersect every triangle with the plane y = h. Returns flat segment list
 * [x0, z0, x1, z1, ...] — exactly what a slicer's first stage produces.
 */
export function sliceAt(pos: ArrayLike<number>, h: number, out: number[] = []): number[] {
  out.length = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const y0 = pos[i + 1] - h, y1 = pos[i + 4] - h, y2 = pos[i + 7] - h;
    if ((y0 > 0 && y1 > 0 && y2 > 0) || (y0 < 0 && y1 < 0 && y2 < 0)) continue;
    let n = 0;
    const pts: number[] = [];
    const edge = (a: number, b: number, ya: number, yb: number) => {
      if ((ya > 0) === (yb > 0)) return;
      const t = ya / (ya - yb);
      pts.push(pos[a] + (pos[b] - pos[a]) * t, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * t);
      n++;
    };
    edge(i, i + 3, y0, y1);
    edge(i + 3, i + 6, y1, y2);
    edge(i + 6, i, y2, y0);
    if (n === 2) out.push(pts[0], pts[1], pts[2], pts[3]);
  }
  return out;
}

/** Placeholder pricing model — replace with your real rates. */
export function estimate(volumeCm3: number) {
  const effective = volumeCm3 * 0.35; // walls + ~20% infill
  const grams = effective * 1.24; // PLA density
  const minutes = 8 + effective * 4.2;
  const price = 9 + grams * 0.12 + (minutes / 60) * 2.5;
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return { price, time: `${h}h ${String(m).padStart(2, "0")}m`, grams };
}

/** A sample "upload" for visitors without an STL handy. */
export function sampleGeometry(): StlInfo {
  const knot = new THREE.TorusKnotGeometry(14, 4.5, 160, 18, 2, 3).toNonIndexed();
  const pos = knot.attributes.position.array as Float32Array;
  // fake an STL buffer roundtrip so the same code path is exercised
  const n = pos.length / 9;
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, n, true);
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50 + 12;
    for (let k = 0; k < 3; k++) {
      // three Y-up → STL Z-up
      dv.setFloat32(o + k * 12, pos[i * 9 + k * 3], true);
      dv.setFloat32(o + k * 12 + 4, -pos[i * 9 + k * 3 + 2], true);
      dv.setFloat32(o + k * 12 + 8, pos[i * 9 + k * 3 + 1] + 20, true);
    }
  }
  return parseStl(buf);
}
