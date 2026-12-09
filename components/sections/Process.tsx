"use client";
/**
 * 7 · PROCESS — from idea to object.
 * One continuous filament line runs down the section; as it passes each step
 * the single 3D object morphs, in one unbroken sweep, through:
 *   Sketch (boiling pencil lines) → 3D model (cyan wireframe)
 *   → Sliced (separated layers, hot edges) → Finished (solid, lit, layer lines)
 * A horizontal "transformation front" climbs the part: below it is the next
 * stage, above it the previous one.
 */
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { LazyView } from "@/components/canvas/LazyView";
import { normalize } from "@/components/three/objects";
import { T } from "@/content/site";
import { useMachine } from "@/lib/store";
import { usePrintReveal } from "@/lib/usePrintReveal";

/** A chunky twisted vase-column: crisp feature edges for the sketch stage. */
function makePart() {
  const g = new THREE.BoxGeometry(0.62, 1.25, 0.62, 3, 64, 3);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.625, x = p.getX(i), z = p.getZ(i);
    const a = y * 1.6;
    const s = 1 + 0.28 * Math.sin((y / 1.25) * Math.PI * 1.2);
    p.setXYZ(i, (x * Math.cos(a) - z * Math.sin(a)) * s, y, (x * Math.sin(a) + z * Math.cos(a)) * s);
  }
  return normalize(g, 1.25);
}

const lineVS = /* glsl */ `
  uniform float uTime, uWobble;
  varying float vY;
  float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
  void main(){
    vY = position.y;
    vec3 p = position;
    // hand-drawn "boil": jitter re-seeded 8×/s
    float seed = floor(uTime * 8.0);
    p += (vec3(h(p + seed), h(p.yzx + seed), h(p.zxy + seed)) - 0.5) * uWobble;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const lineFS = /* glsl */ `
  uniform vec3 uColor; uniform float uLo, uHi, uOpacity;
  varying float vY;
  void main(){
    if (vY < uLo || vY > uHi) discard;
    float front = 1.0 - smoothstep(0.0, 0.03, min(abs(vY - uLo), abs(vY - uHi)));
    gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.353, 0.122), front), uOpacity);
  }`;

function lineMat(color: string, opacity: number, wobble: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) }, uLo: { value: 0 }, uHi: { value: 0 },
      uOpacity: { value: opacity }, uTime: { value: 0 }, uWobble: { value: wobble },
    },
    vertexShader: lineVS,
    fragmentShader: lineFS,
    transparent: true,
    depthWrite: false,
  });
}

function solidMat() {
  const uniforms = {
    uSlLo: { value: 0 }, uSlHi: { value: 0 }, uSoLo: { value: 0 }, uSoHi: { value: 0 },
    uLayer: { value: 0.045 },
  };
  const m = new THREE.MeshStandardMaterial({ color: "#EDE8DF", roughness: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vL;\nvarying vec3 vUpV;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvL = position;\nvUpV = normalize(normalMatrix * vec3(0.,1.,0.));");
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uSlLo, uSlHi, uSoLo, uSoHi, uLayer;\nvarying vec3 vL;\nvarying vec3 vUpV;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         bool solid = vL.y >= uSoLo && vL.y <= uSoHi;
         bool sliced = vL.y >= uSlLo && vL.y <= uSlHi;
         if (!solid && !sliced) discard;
         float hotEdge = 0.0;
         if (!solid) {
           float f = fract(vL.y / uLayer);
           if (f > 0.55) discard;                  // gaps between slices
           hotEdge = smoothstep(0.4, 0.55, f);     // hot top edge of each slice
           diffuseColor.rgb = mix(vec3(0.24,0.9,0.82)*0.6, vec3(1.0,0.353,0.122), hotEdge);
         } else {
           diffuseColor.rgb *= 0.93 + 0.07 * abs(sin(vL.y / 0.006));
         }`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
         if (solid) normal = normalize(normal + vUpV * 0.2 * cos(vL.y / 0.006 * 3.14159));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0,0.353,0.122) * hotEdge * 1.4;",
      );
  };
  m.customProgramCacheKey = () => "process-solid";
  (m.userData as { u: typeof uniforms }).u = uniforms;
  return m as THREE.MeshStandardMaterial & { userData: { u: typeof uniforms } };
}

function MorphScene({ stage }: { stage: () => number }) {
  const { geo, edges, wire } = useMemo(() => {
    const g = makePart();
    return { geo: g, edges: new THREE.EdgesGeometry(g, 18), wire: new THREE.WireframeGeometry(g) };
  }, []);
  const H = useMemo(() => { geo.computeBoundingBox(); return geo.boundingBox!.max.y; }, [geo]);
  const sketch = useMemo(() => lineMat("#EDE8DF", 0.95, 0.012), []);
  const wireM = useMemo(() => lineMat("#3EE6D1", 0.55, 0), []);
  const solid = useMemo(() => solidMat(), []);
  const grp = useRef<THREE.Group>(null);

  useFrame(({ clock }, dt) => {
    const s = THREE.MathUtils.clamp(stage(), 0, 3);
    const k = Math.min(2, Math.floor(s));
    const f = s >= 3 ? 1 : s - k;
    const F = -0.02 + f * (H + 0.04); // transformation front
    // visible range [lo, hi] per stage j
    const range = (j: number): [number, number] => {
      if (s >= 3) return j === 3 ? [-1, 9] : [0, -1];
      if (j === k) return [F, 9];
      if (j === k + 1) return [-1, F];
      return [0, -1];
    };
    const [a0, a1] = range(0), [b0, b1] = range(1), [c0, c1] = range(2), [d0, d1] = range(3);
    sketch.uniforms.uLo.value = a0; sketch.uniforms.uHi.value = a1;
    sketch.uniforms.uTime.value = clock.elapsedTime;
    wireM.uniforms.uLo.value = b0; wireM.uniforms.uHi.value = b1;
    solid.userData.u.uSlLo.value = c0; solid.userData.u.uSlHi.value = c1;
    solid.userData.u.uSoLo.value = d0; solid.userData.u.uSoHi.value = d1;
    if (grp.current) grp.current.rotation.y += dt * 0.25;
  });

  return (
    <group ref={grp} position={[0, -0.05, 0]}>
      <lineSegments geometry={edges} material={sketch} />
      <lineSegments geometry={wire} material={wireM} />
      <mesh geometry={geo} material={solid} />
    </group>
  );
}

export function Process() {
  const ref = useRef<HTMLElement>(null);
  usePrintReveal(ref);
  const lang = useMachine((s) => s.lang);
  const reduced = useMachine((s) => s.reducedMotion);
  const t = T[lang];
  const lineRef = useRef<HTMLElement>(null);
  const stepsRef = useRef<HTMLOListElement>(null);

  // section scroll → stage 0..3 with plateaus so each stage can be read
  const raw = () => {
    const el = ref.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
  };
  const domState = useRef({ p: -1, on: -1 });
  const stage = () => {
    if (reduced) return 3;
    const x = raw() * 3.4 - 0.2;
    const k = Math.floor(x), f = x - k;
    const eased = k + THREE.MathUtils.smoothstep(f, 0.25, 0.75);
    // side effect: drive the DOM filament line + active step (cheap, imperative)
    const p = Math.round(Math.min(1, Math.max(0, eased / 3)) * 1000) / 1000;
    const on = Math.max(0, Math.min(4, Math.floor(eased + 0.5) + 1));
    if (p !== domState.current.p && lineRef.current) {
      lineRef.current.style.transform = `scaleY(${p})`;
      domState.current.p = p;
    }
    const items = stepsRef.current?.children;
    if (items && on !== domState.current.on) {
      for (let i = 0; i < items.length; i++) items[i].classList.toggle("is-on", i < on);
      domState.current.on = on;
    }
    return eased;
  };

  return (
    <section id="process" ref={ref} className="section process" aria-labelledby="process-title">
      <div className="process__sticky" data-zhop>
        <div className="process__col">
          <header className="section__head">
            <p className="kicker mono" data-print>{t.processKicker}</p>
            <h2 id="process-title" className="display h2" data-print>{t.processTitle}</h2>
          </header>
          <div className="process__steps">
            <div className="process__line" aria-hidden="true">
              <i ref={lineRef} />
            </div>
            <ol ref={stepsRef}>
              {t.steps.map((s, i) => (
                <li key={i}>
                  <span className="process__num mono">0{i + 1}</span>
                  <div>
                    <h3 className="display">{s.t}</h3>
                    <p>{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
        <LazyView
          className="process__view"
          camera={{ position: [0, 1.15, 3.5], fov: 32, target: [0, 0.6, 0] }}
          label="One object morphing from sketch to wireframe to sliced layers to finished part"
        >
          <MorphScene stage={stage} />
        </LazyView>
      </div>
    </section>
  );
}
