"use client";
/**
 * 8 · SIGNATURE MOMENT — "Print your word".
 * Type anything + Enter → the same live slicer used for the hero generates a
 * real toolpath and the nozzle prints it in < 4 s. The finished part stands up
 * and turntables; then: "Want this for real? Get a quote."
 */
import { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { LazyView } from "@/components/canvas/LazyView";
import { PrintedText } from "@/components/three/PrintedText";
import { SlabButton } from "@/components/ui/SlabButton";
import { scrollToId } from "@/components/providers/AppShell";
import { getBedTexture } from "@/components/sections/Hero";
import { T } from "@/content/site";
import { useMachine } from "@/lib/store";
import { usePrintReveal } from "@/lib/usePrintReveal";

const MAX_LEN = 18;

function WordScene({ word, onDone, instant }: { word: string; onDone: () => void; instant: boolean }) {
  const { size, camera } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const visH = 2 * cam.position.length() * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const fit = Math.min(5.2, visH * (size.width / size.height) * 0.8);
  const rtl = /[֐-ࣿ]/.test(word);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.004, 0]}>
        <planeGeometry args={[fit * 1.6, fit * 1.6]} />
        <meshBasicMaterial map={getBedTexture()} color="#a6a6a6" toneMapped={false} transparent depthWrite={false} />
      </mesh>
      {word && (
        <PrintedText
          key={word}
          text={word}
          fitWidth={Math.min(fit, word.length * 0.75 + 0.8)}
          duration={3.6}
          instant={instant}
          quality={size.width < 700 ? "low" : "high"}
          rtl={rtl}
          showcase
          onDone={onDone}
        />
      )}
    </group>
  );
}

export function PrintYourWord() {
  const ref = useRef<HTMLElement>(null);
  usePrintReveal(ref);
  const lang = useMachine((s) => s.lang);
  const reduced = useMachine((s) => s.reducedMotion);
  const t = T[lang];
  const [value, setValue] = useState("");
  const [word, setWord] = useState("");
  const [status, setStatus] = useState<"idle" | "printing" | "done">("idle");

  // an empty bed looks broken: the first time the section comes into view the
  // machine prints a sample word on its own, inviting the visitor to try theirs
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setWord((w) => w || (lang === "fa" ? "سلام" : "Hello"));
      setStatus((st) => (st === "idle" ? "printing" : st));
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [lang]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = value.trim().slice(0, MAX_LEN);
    if (!w) return;
    // re-printing the same word: force a remount by toggling through ""
    if (w === word) { setWord(""); requestAnimationFrame(() => setWord(w)); } else setWord(w);
    setStatus("printing");
  };

  return (
    <section id="print-your-word" ref={ref} className="section word" aria-labelledby="word-title">
      <div className="word__inner">
        <header className="section__head word__head">
          <p className="kicker mono" data-print>{t.wordKicker}</p>
          <h2 id="word-title" className="display h2" data-print>{t.wordTitle}</h2>
        </header>
        <form className="word__form" onSubmit={submit} data-print>
          <label htmlFor="word-input" className="sr-only">{t.wordTitle}</label>
          <span className="word__prompt mono" aria-hidden="true">&gt; M117</span>
          <input
            id="word-input"
            className="word__input display"
            value={value}
            maxLength={MAX_LEN}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t.wordPlaceholder}
            autoComplete="off"
            spellCheck={false}
            dir="auto"
          />
          <button type="submit" className="chip chip--hot" disabled={!value.trim() || status === "printing"}>
            {status === "printing" ? t.wordPrinting : `${t.wordPrint} ⏎`}
          </button>
        </form>
        <LazyView
          className="word__view"
          camera={{ position: [0, 3.6, 3.4], fov: 32, target: [0, 0.2, 0.1] }}
          label={word ? `3D print of the word ${word}` : "Empty print bed"}
        >
          <WordScene word={word} instant={reduced} onDone={() => setStatus("done")} />
        </LazyView>
        <div className={`word__cta ${status === "done" ? "is-on" : ""}`} aria-live="polite">
          {status === "done" && (
            <SlabButton href="#quote" onClick={(e) => { e.preventDefault(); scrollToId("quote"); }}>
              {t.wordDone}
            </SlabButton>
          )}
        </div>
      </div>
    </section>
  );
}
