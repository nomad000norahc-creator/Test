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
import { machine, scrollState, useMachine } from "@/lib/store";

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

function HeroScene({ playing, instant, spaghetti, onFailure }: { playing: boolean; instant: boolean; spaghetti: boolean; onFailure: (p: "start" | "recovered") => void }) {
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
  useFrame(() => {
    // as the hero scrolls away the bed tilts slightly toward the viewer
    if (group.current) group.current.rotation.x = Math.min(0.35, scrollState.y / 2400);
  });
  return (
    <group ref={group}>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.004, 0]}>
        <planeGeometry args={[fit * 1.5, fit * 1.5]} />
        <meshStandardMaterial map={getBedTexture()} transparent roughness={0.85} depthWrite={false} />
      </mesh>
      <PrintedText
        text={BRAND_NAME}
        fitWidth={fit}
        duration={6.5}
        playing={playing}
        instant={instant}
        quality={quality}
        spaghetti={spaghetti}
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

  // easter egg: 1 in 20 visits (force with ?spaghetti=1)
  useEffect(() => {
    const force = new URLSearchParams(location.search).get("spaghetti") === "1";
    setSpaghetti(force || Math.random() < 0.05);
  }, []);

  return (
    <section id="top" className="hero" aria-labelledby="hero-title">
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
    </section>
  );
}
