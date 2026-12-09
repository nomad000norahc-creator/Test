/**
 * Procedural "client prints". Every function returns a BufferGeometry that sits
 * on the bed (min y = 0), is centred on XZ and normalised to ~1 unit tall/wide.
 * Swap any of these for real GLB/STL models later — the slice shader works on any mesh.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PrintShape, ServiceShape } from "@/content/site";

function clean(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute("uv");
  n.clearGroups();
  return n;
}
function merge(list: THREE.BufferGeometry[]) {
  const m = mergeGeometries(list.map(clean), false)!;
  return m;
}
/** Sit on bed, centre XZ, fit into a unit box. */
export function normalize(g: THREE.BufferGeometry, maxSize = 1) {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const size = new THREE.Vector3();
  b.getSize(size);
  const s = maxSize / Math.max(size.x, size.y, size.z);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.scale(s, s, s);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function gear(teeth = 14) {
  const shape = new THREE.Shape();
  const rO = 0.5, rI = 0.42;
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const r = i % 4 === 1 || i % 4 === 2 ? rO : rI;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.12, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const p = new THREE.Path();
    p.absarc(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.06, 0, Math.PI * 2, true);
    shape.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.32, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 18 });
  g.rotateX(-Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.2, 32, 1, true);
  hub.translate(0, 0.42, 0);
  return normalize(merge([g, hub]));
}

function vase() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const r = 0.18 + 0.16 * Math.sin(t * Math.PI * 1.1 + 0.3) + 0.05 * Math.sin(t * 9) * (1 - t);
    pts.push(new THREE.Vector2(Math.max(0.06, r), t * 1.2));
  }
  const g = new THREE.LatheGeometry(pts, 72);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x);
    const r = Math.hypot(v.x, v.z) * (1 + 0.06 * Math.sin(a * 10 + v.y * 6));
    const tw = a + v.y * 1.2;
    p.setXYZ(i, Math.cos(tw) * r, v.y, Math.sin(tw) * r);
  }
  const base = new THREE.CylinderGeometry(0.2, 0.2, 0.02, 48);
  base.translate(0, 0.01, 0);
  return normalize(merge([g, base]));
}

function figurine() {
  const prof = [
    [0, 0], [0.34, 0], [0.34, 0.06], [0.26, 0.1], [0.22, 0.14], [0.17, 0.3], [0.2, 0.5], [0.24, 0.58],
    [0.22, 0.66], [0.1, 0.7], [0.08, 0.74], [0, 0.74],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(prof, 48);
  const head = new THREE.SphereGeometry(0.15, 32, 20);
  head.scale(1, 1.15, 1);
  head.translate(0, 0.9, 0);
  const visor = new THREE.TorusGeometry(0.13, 0.025, 10, 40);
  visor.rotateX(Math.PI / 2);
  visor.translate(0, 0.9, 0);
  const armL = new THREE.CapsuleGeometry(0.05, 0.3, 4, 12);
  armL.rotateZ(0.35); armL.translate(-0.26, 0.45, 0);
  const armR = armL.clone(); armR.scale(-1, 1, 1);
  return normalize(merge([body, head, visor, armL, armR]));
}

function bracket() {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(1, 0); s.lineTo(1, 0.18); s.lineTo(0.3, 0.18);
  s.quadraticCurveTo(0.18, 0.18, 0.18, 0.3); s.lineTo(0.18, 1); s.lineTo(0, 1); s.lineTo(0, 0);
  [[0.6, 0.09], [0.85, 0.09]].forEach(([x, y]) => { const h = new THREE.Path(); h.absarc(x, y, 0.045, 0, Math.PI * 2, true); s.holes.push(h); });
  [[0.09, 0.6], [0.09, 0.85]].forEach(([x, y]) => { const h = new THREE.Path(); h.absarc(x, y, 0.045, 0, Math.PI * 2, true); s.holes.push(h); });
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 16 });
  // gusset rib
  const rib = new THREE.Shape();
  rib.moveTo(0.18, 0.18); rib.lineTo(0.7, 0.18); rib.lineTo(0.18, 0.7); rib.lineTo(0.18, 0.18);
  const r = new THREE.ExtrudeGeometry(rib, { depth: 0.08, bevelEnabled: false });
  r.translate(0, 0, 0.21);
  return normalize(merge([g, r]));
}

function batch() {
  const list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      const nut = new THREE.CylinderGeometry(0.12, 0.12, 0.16 + ((i + j) % 2) * 0.12, 6);
      nut.translate((i - 1) * 0.34, 0.08 + ((i + j) % 2) * 0.06, (j - 1) * 0.34);
      list.push(nut);
    }
  return normalize(merge(list));
}

function knot() {
  const g = new THREE.TorusKnotGeometry(0.32, 0.1, 180, 16, 2, 3);
  return normalize(g);
}

function lattice() {
  const list: THREE.BufferGeometry[] = [];
  const n = 4;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const x = i / n - 0.5, z = j / n - 0.5;
      const post = new THREE.BoxGeometry(0.04, 0.5, 0.04);
      post.translate(x, 0.25, z);
      list.push(post);
      if (i < n) { const b = new THREE.BoxGeometry(0.25, 0.04, 0.04); b.translate(x + 0.125, 0.25 + ((i + j) % 2) * 0.2 - 0.1, z); list.push(b); }
      if (j < n) { const b = new THREE.BoxGeometry(0.04, 0.04, 0.25); b.translate(x, 0.25 - ((i + j) % 2) * 0.2 + 0.1, z + 0.125); list.push(b); }
    }
  const plate = new THREE.BoxGeometry(1.05, 0.04, 1.05);
  plate.translate(0, 0.02, 0);
  list.push(plate);
  return normalize(merge(list));
}

function dome() {
  const g = new THREE.IcosahedronGeometry(0.5, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, 0);
  return normalize(g);
}

function twist() {
  const g = new THREE.BoxGeometry(0.4, 1.4, 0.4, 2, 60, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.7, x = p.getX(i), z = p.getZ(i);
    const a = y * 2.4;
    const s = 1 - 0.25 * Math.sin((y / 1.4) * Math.PI);
    p.setXYZ(i, (x * Math.cos(a) - z * Math.sin(a)) * s, y, (x * Math.sin(a) + z * Math.cos(a)) * s);
  }
  return normalize(g);
}

function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.35);
  s.bezierCurveTo(-0.6, 0.05, -0.35, 0.55, 0, 0.25);
  s.bezierCurveTo(0.35, 0.55, 0.6, 0.05, 0, -0.35);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 5, curveSegments: 28 });
  return normalize(g);
}

function drone() {
  const list: THREE.BufferGeometry[] = [];
  const a = new THREE.BoxGeometry(1.1, 0.06, 0.09); a.rotateY(Math.PI / 4); list.push(a);
  const b = new THREE.BoxGeometry(1.1, 0.06, 0.09); b.rotateY(-Math.PI / 4); list.push(b);
  const core = new THREE.BoxGeometry(0.28, 0.1, 0.36); list.push(core);
  for (let k = 0; k < 4; k++) {
    const ang = Math.PI / 4 + (k * Math.PI) / 2;
    const ring = new THREE.TorusGeometry(0.17, 0.02, 8, 40);
    ring.rotateX(Math.PI / 2);
    ring.translate(Math.cos(ang) * 0.39, 0.02, Math.sin(ang) * 0.39);
    list.push(ring);
    const motor = new THREE.CylinderGeometry(0.05, 0.05, 0.1, 16);
    motor.translate(Math.cos(ang) * 0.39, 0.05, Math.sin(ang) * 0.39);
    list.push(motor);
  }
  return normalize(merge(list));
}

const cache = new Map<string, THREE.BufferGeometry>();
export function getShape(shape: PrintShape | ServiceShape): THREE.BufferGeometry {
  if (cache.has(shape)) return cache.get(shape)!;
  const fn: Record<string, () => THREE.BufferGeometry> = { gear, vase, figurine, bracket, batch, knot, lattice, dome, twist, heart, drone };
  const g = (fn[shape] ?? vase)();
  cache.set(shape, g);
  return g;
}
