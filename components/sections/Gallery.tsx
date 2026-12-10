"use client";
/**
 * 6 · GALLERY — the print bed rotates.
 * A flexible build plate in perspective carries the client prints. Scrolling
 * the (sticky) section spins it like a turntable. Clicking a print pops it off:
 * the spring-steel sheet flexes up ("pop" bend), the part lifts, and a
 * full-screen case study opens with an orbitable 3D model.
 * A real HTML list mirrors the prints for keyboard + screen-reader users.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { OrbitControls, View, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { LazyView, StudioLights } from "@/components/canvas/LazyView";
import { getShape } from "@/components/three/objects";
import { createSliceMaterial } from "@/components/three/sliceMaterial";
import { GALLERY, T, type GalleryPrint } from "@/content/site";
import { machine, useMachine } from "@/lib/store";
import { usePrintReveal } from "@/lib/usePrintReveal";
import { lenisInstance } from "@/components/providers/AppShell";

const PLATE_R = 1.6;

/* ───────── textured PEI spring-steel sheet (generated, no image request) ───────── */
let peiTex: THREE.Texture | null = null;
function getPeiTexture() {
  if (peiTex) return peiTex;
  const s = 512;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  g.fillStyle = "#7c6a48";
  g.fillRect(0, 0, s, s);
  // powder-coat grain: dense light/dark speckle
  const img = g.getImageData(0, 0, s, s);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 26;
    img.data[i] += n; img.data[i + 1] += n * 0.9; img.data[i + 2] += n * 0.7;
  }
  g.putImageData(img, 0, 0);
  // faint printed alignment grid
  g.strokeStyle = "rgba(20,16,10,0.18)";
  g.lineWidth = 1;
  for (let i = 0; i <= s; i += s / 10) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
  }
  peiTex = new THREE.CanvasTexture(c);
  peiTex.colorSpace = THREE.SRGBColorSpace;
  peiTex.anisotropy = 4;
  return peiTex;
}

/* ───────── flexible plate: vertex-bend shader on a standard material ───────── */
function usePlateMaterial() {
  return useMemo(() => {
    const uniforms = { uBend: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) } };
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.62, metalness: 0.35, map: getPeiTexture() });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\nuniform float uBend; uniform vec2 uDir;`)
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           // plate geometry lies in XY (rotated to the floor later); bend toward uDir
           float along = dot(position.xy, uDir);
           float k = max(0.0, along + ${(PLATE_R * 0.2).toFixed(2)});
           transformed.z += uBend * 0.09 * k * k;`,
        );
    };
    m.customProgramCacheKey = () => "plate-bend";
    (m.userData as { uniforms: typeof uniforms }).uniforms = uniforms;
    return m as THREE.MeshStandardMaterial & { userData: { uniforms: typeof uniforms } };
  }, []);
}

function PrintOnPlate({
  p, angle, lifted, hovered, onPick, onHover,
}: {
  p: GalleryPrint; angle: number; lifted: boolean; hovered: boolean;
  onPick: () => void; onHover: (h: boolean) => void;
}) {
  const mat = useMemo(() => createSliceMaterial(p.color, { infill: "gyroid" }), [p.color]);
  const ref = useRef<THREE.Group>(null);
  const r = PLATE_R * 0.66;
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const u = mat.userData.uniforms;
    u.uLayerH.value = 0.008;
    const targetY = lifted ? 0.55 : hovered ? 0.04 : 0;
    g.position.y = THREE.MathUtils.damp(g.position.y, targetY, lifted ? 5 : 10, dt);
    const s = THREE.MathUtils.damp(g.scale.x, hovered || lifted ? 0.5 : 0.44, 10, dt);
    g.scale.setScalar(s);
    if (lifted) g.rotation.y += dt * 0.7; // slow turntable while presented
  });
  return (
    <group position={[Math.cos(angle) * r, 0, Math.sin(angle) * r]}>
      <group
        ref={ref}
        scale={0.44}
        onClick={(e) => { e.stopPropagation(); onPick(); }}
        onPointerOver={(e) => { e.stopPropagation(); onHover(true); }}
        onPointerOut={() => onHover(false)}
      >
        <mesh geometry={getShape(p.shape)} material={mat} />
      </group>
    </group>
  );
}

function PlateScene({ progress, picked, hovered, onPick, onHover }: {
  progress: () => number; picked: string | null; hovered: string | null;
  onPick: (id: string) => void; onHover: (id: string | null) => void;
}) {
  const plate = useRef<THREE.Group>(null);
  const mat = usePlateMaterial();
  const bend = useRef({ v: 0, vel: 0, target: 0 });
  const lastPick = useRef<string | null>(null);

  useFrame((_, dt) => {
    if (plate.current) {
      const target = progress() * Math.PI * 1.6;
      plate.current.rotation.y = THREE.MathUtils.damp(plate.current.rotation.y, target, 4, dt);
    }
    // spring-damped "pop" bend whenever a new print is picked
    if (picked && picked !== lastPick.current) {
      bend.current.vel += 9;
      const idx = GALLERY.findIndex((g) => g.id === picked);
      const a = (idx / GALLERY.length) * Math.PI * 2;
      mat.userData.uniforms.uDir.value.set(Math.cos(a), -Math.sin(a));
    }
    lastPick.current = picked;
    const b = bend.current;
    const acc = -b.v * 90 - b.vel * 9;
    b.vel += acc * dt;
    b.v += b.vel * dt;
    mat.userData.uniforms.uBend.value = b.v;
  });

  return (
    <group position={[0, -0.25, 0]}>
      <group ref={plate}>
        <mesh rotation-x={-Math.PI / 2} material={mat} receiveShadow>
          <circleGeometry args={[PLATE_R, 96, 0, Math.PI * 2]} />
        </mesh>
        {/* plate rim */}
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, 0]}>
          <ringGeometry args={[PLATE_R, PLATE_R + 0.03, 96]} />
          <meshStandardMaterial color="#3a3836" metalness={0.8} roughness={0.35} />
        </mesh>
        {GALLERY.map((p, i) => (
          <PrintOnPlate
            key={p.id}
            p={p}
            angle={(i / GALLERY.length) * Math.PI * 2}
            lifted={picked === p.id}
            hovered={hovered === p.id}
            onPick={() => onPick(p.id)}
            onHover={(h) => onHover(h ? p.id : null)}
          />
        ))}
      </group>
    </group>
  );
}

/* ───────── Case study modal with its own orbitable view ───────── */
function CaseStudy({ p, onClose }: { p: GalleryPrint; onClose: () => void }) {
  const lang = useMachine((s) => s.lang);
  const t = T[lang];
  const close = useRef<HTMLButtonElement>(null);
  const viewEl = useRef<HTMLDivElement>(null);
  const [orbitEl, setOrbitEl] = useState<HTMLElement | null>(null);
  const mat = useMemo(() => createSliceMaterial(p.color, { infill: "gyroid" }), [p.color]);
  mat.userData.uniforms.uLayerH.value = 0.006;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    close.current?.focus();
    lenisInstance?.stop();
    machine.set({ modal: true });
    setOrbitEl(viewEl.current);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        // minimal focus trap: only the close button + links inside
        const f = Array.from(document.querySelectorAll<HTMLElement>(".case button, .case a"));
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1]?.focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0]?.focus(); }
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      lenisInstance?.start();
      machine.set({ modal: false });
      prev?.focus();
    };
  }, [onClose]);

  return (
    <div className="case" role="dialog" aria-modal="true" aria-labelledby="case-title">
      <div className="case__view" ref={viewEl}>
        <View className="view-fill">
          <PerspectiveCamera makeDefault position={[1.4, 1.1, 1.8]} fov={35} />
          <StudioLights />
          <mesh geometry={getShape(p.shape)} material={mat} position={[0, -0.45, 0]} />
          {orbitEl && <OrbitControls domElement={orbitEl} enablePan={false} minDistance={1.2} maxDistance={4} autoRotate autoRotateSpeed={0.6} target={[0, 0, 0]} />}
        </View>
        <p className="case__hint mono" aria-hidden="true">DRAG TO ORBIT</p>
      </div>
      <div className="case__info">
        <p className="kicker mono">{t.caseStudy} · {p.client}</p>
        <h3 id="case-title" className="display h2">{p.title[lang]}</h3>
        <p>{p.summary[lang]}</p>
        <dl className="case__specs mono">
          <div><dt>{t.material}</dt><dd>{p.specs.material}</dd></div>
          <div><dt>{t.printTime}</dt><dd>{p.specs.time}</dd></div>
          <div><dt>{t.layers}</dt><dd>{p.specs.layers}</dd></div>
          <div><dt>{t.layerHeight}</dt><dd>{p.specs.layerHeight}</dd></div>
        </dl>
        <button ref={close} type="button" className="chip case__close" onClick={onClose}>
          ✕ {t.close}
        </button>
      </div>
    </div>
  );
}

export function Gallery() {
  const ref = useRef<HTMLElement>(null);
  usePrintReveal(ref);
  const lang = useMachine((s) => s.lang);
  const t = T[lang];
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const reduced = useMachine((s) => s.reducedMotion);

  const progress = () => {
    const el = ref.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
  };

  const pick = (id: string) => {
    setPicked(id);
    window.setTimeout(() => setOpen(id), reduced ? 0 : 650);
  };
  const current = GALLERY.find((g) => g.id === open);

  return (
    <section id="gallery" ref={ref} className="section gallery" aria-labelledby="gallery-title">
      <div className="gallery__sticky">
        <header className="section__head gallery__head">
          <p className="kicker mono" data-print>{t.galleryKicker}</p>
          <h2 id="gallery-title" className="display h2" data-print>{t.galleryTitle}</h2>
          <p className="hint mono" data-print>{t.galleryHint}</p>
        </header>
        <LazyView
          className="gallery__view"
          camera={{ position: [0, 2.5, 4.1], fov: 33, target: [0, -0.2, 0] }}
          label="Rotating build plate with finished client prints"
        >
          <PlateScene progress={progress} picked={picked} hovered={hovered} onPick={pick} onHover={setHovered} />
        </LazyView>
        <ol className="gallery__list mono">
          {GALLERY.map((g, i) => (
            <li key={g.id}>
              <button
                type="button"
                className={hovered === g.id ? "is-hot" : ""}
                onClick={() => pick(g.id)}
                onFocus={() => setHovered(g.id)}
                onBlur={() => setHovered(null)}
                onPointerEnter={() => setHovered(g.id)}
                onPointerLeave={() => setHovered(null)}
              >
                <span>{String(i + 1).padStart(2, "0")}</span> {g.title[lang]}
              </button>
            </li>
          ))}
        </ol>
      </div>
      {current && <CaseStudy p={current} onClose={() => { setOpen(null); setPicked(null); }} />}
    </section>
  );
}
