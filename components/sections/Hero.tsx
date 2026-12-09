"use client";
/**
 * 1 · HERO — the logo is printed live.
 * Outer wall → gyroid infill → top skin, layer by layer, from a real toolpath.
 * A static SVG outline of the logo is painted first (LCP-safe) and swapped for
 * the live WebGL print once the shared canvas has rendered a frame.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LazyView } from "@/components/canvas/LazyView";
import { PrintedText } from "@/components/three/PrintedText";
import { GcodeResolve } from "@/components/ui/GcodeResolve";
import { SlabButton } from "@/components/ui/SlabButton";
import { scrollToId } from "@/components/providers/AppShell";
import { BRAND_NAME, T } from "@/content/site";
import { machine, useMachine } from "@/lib/store";

/* ───────────── PEI build-plate texture (generated, no image request) ───────────── */
let bedTex: THREE.Texture | null = null;
export function getBedTexture() {
  if (bedTex) return bedTex;
  const s = 512;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s / 2);
  grd.addColorStop(0, "rgba(34,33,35,1)");
  grd.addColorStop(0.65, "rgba(24,24,26,0.9)");
  grd.addColorStop(1, "rgba(11,11,12,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  // PEI sparkle
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * s, y = Math.random() * s;
    const d = Math.hypot(x - s / 2, y - s / 2) / (s / 2);
    if (d > 1) continue;
    g.fillStyle = `rgba(237,232,223,${(Math.random() * 0.05 * (1 - d)).toFixed(3)})`;
    g.fillRect(x, y, 1, 1);
  }
  // faint grid
  g.strokeStyle = "rgba(237,232,223,0.035)";
  g.lineWidth = 1;
  for (let i = 0; i <= s; i += s / 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
  }
  // mask the grid to the plate circle
  g.globalCompositeOperation = "destination-in";
  const m = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
  m.addColorStop(0, "rgba(0,0,0,1)");
  m.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = m;
  g.fillRect(0, 0, s, s);
  bedTex = new THREE.CanvasTexture(c);
  bedTex.colorSpace = THREE.SRGBColorSpace;
  return bedTex;
}

/* Scroll → print progress.
 * The section is tall (≈260vh) with a sticky 100svh stage, so the first
 * screenful of scrolling IS the print: 0 → 1 as the stage travels its track.
 * A short automatic "intro" lays down the first perimeters after boot, so the
 * page is never a blank bed — then scroll owns the Z axis. Scroll back = un-print. */
const INTRO = 0.1;
const INTRO_S = 1.8;

function HeroScene({
  section, readout, playing, instant, spaghetti, onFailure,
}: {
  section: React.RefObject<HTMLElement | null>;
  readout: React.RefObject<HTMLElement | null>;
  playing: boolean; instant: boolean; spaghetti: boolean;
  onFailure: (p: "start" | "recovered") => void;
}) {
  const { size, camera } = useThree();
  const quality = size.width < 700 ? "low" : "high";
  // fit the logo into ~86% of the visible width at the bed plane
  const fit = useMemo(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const dist = cam.position.length();
    const visH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    return Math.min(9, visH * (size.width / size.height) * 0.86);
  }, [size.width, size.height, camera]);
  const group = useRef<THREE.Group>(null);
  const st = useRef({ intro: 0, scroll: 0 });

  useFrame((_, dt) => {
    const s = st.current;
    if (playing) s.intro = Math.min(1, s.intro + Math.min(dt, 0.05) / INTRO_S);
    const el = section.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const track = Math.max(1, r.height - window.innerHeight);
      s.scroll = THREE.MathUtils.clamp(-r.top / track, 0, 1);
    }
    if (group.current) {
      // the bed slowly tilts toward the viewer while printing → layer height reads
      const p = s.scroll;
      group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, 0.06 + p * 0.3, 6, dt);
      group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, (p - 0.5) * 0.1, 6, dt);
    }
  });

  const target = () => {
    const s = st.current;
    const intro = INTRO * (1 - Math.pow(1 - s.intro, 3));
    // scroll only takes over once the intro has laid the first wall
    return Math.max(intro, INTRO + s.scroll * (1 - INTRO) * (s.intro >= 1 ? 1 : s.intro));
  };

  return (
    <group ref={group}>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.004, 0]}>
        <planeGeometry args={[fit * 1.5, fit * 1.5]} />
        <meshStandardMaterial map={getBedTexture()} transparent roughness={0.85} depthWrite={false} />
      </mesh>
      <PrintedText
        text={BRAND_NAME}
        fitWidth={fit}
        target={instant ? undefined : target}
        instant={instant}
        quality={quality}
        spaghetti={spaghetti}
        readout={readout}
        onDone={() => machine.set({ heroPrinted: true })}
        onFailure={onFailure}
      />
    </group>
  );
}

export function Hero() {
  const lang = useMachine((s) => s.lang);
  const booted = useMachine((s) => s.booted);
  const webglReady = useMachine((s) => s.webglReady);
  const reduced = useMachine((s) => s.reducedMotion);
  const t = T[lang];
  const [note, setNote] = useState<"" | "fail" | "ok">("");
  const [spaghetti, setSpaghetti] = useState(false);
  const section = useRef<HTMLElement>(null);
  const readout = useRef<HTMLSpanElement>(null);

  // easter egg: 1 in 20 visits (force with ?spaghetti=1)
  useEffect(() => {
    const force = new URLSearchParams(location.search).get("spaghetti") === "1";
    setSpaghetti(force || Math.random() < 0.05);
  }, []);

  return (
    <section id="top" ref={section} className={`hero ${reduced ? "hero--static" : ""}`} aria-labelledby="hero-title">
      <div className="hero__pin">
      <div className="hero__stage">
        {/* LCP: static SVG outline, drawn as a single extrusion line, replaced by WebGL */}
        <svg
          className={`hero__static ${webglReady ? "is-hidden" : ""}`}
          viewBox="0 0 1200 260"
          aria-hidden="true"
          preserveAspectRatio="xMidYMid meet"
        >
          <text x="600" y="160" textAnchor="middle" textLength="1080" lengthAdjust="spacingAndGlyphs">
            {BRAND_NAME}
          </text>
        </svg>
        <LazyView
          className="hero__view"
          ahead={0}
          camera={{ position: [0, 5.4, 4.6], fov: 30, target: [0, 0, 0.15] }}
        >
          <HeroScene
            section={section}
            readout={readout}
            playing={booted && webglReady}
            instant={reduced}
            spaghetti={spaghetti && !reduced}
            onFailure={(p) => {
              setNote(p === "start" ? "fail" : "ok");
              if (p === "recovered") window.setTimeout(() => setNote(""), 3200);
            }}
          />
        </LazyView>
        <p className={`hero__note mono ${note ? "is-on" : ""} ${note === "fail" ? "is-fail" : ""}`} role="status">
          {note === "fail" ? "⚠ M600 · spaghetti detected · pausing…" : note === "ok" ? `✓ ${t.failure}` : ""}
        </p>
      </div>

      <div className="hero__copy">
        <h1 id="hero-title" className="sr-only">{BRAND_NAME} — {t.heroHeadline}</h1>
        <GcodeResolve
          as="p"
          className="hero__headline display"
          gcode={t.heroGcode}
          text={t.heroHeadline}
          start={booted}
          instant={reduced}
        />
        <p className="hero__sub">{t.heroSub}</p>
        <div className="hero__ctas">
          <SlabButton href="#quote" onClick={(e) => { e.preventDefault(); scrollToId("quote"); }}>{t.ctaQuote}</SlabButton>
          <SlabButton href="#gallery" variant="bone" onClick={(e) => { e.preventDefault(); scrollToId("gallery"); }}>{t.ctaWork}</SlabButton>
        </div>
      </div>
      <div className="hero__scrollcue mono" aria-hidden="true">
        <span>SCROLL = Z</span>
        <i />
      </div>
      <div className="hero__readout mono" aria-hidden="true">
        <b /> <span ref={readout}>LAYER 0/8 · HOMING · 0%</span>
      </div>
      </div>
    </section>
  );
}
