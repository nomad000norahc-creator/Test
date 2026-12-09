"use client";
/**
 * 9 · FINAL CTA + FOOTER — print complete.
 * "Upload your STL — get a price in 60 seconds". Dropping a file parses it
 * locally, prints it bottom-up in 3D, and runs a REAL planar slice
 * (triangle/plane intersection) layer by layer on a 2D toolpath preview.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { LazyView } from "@/components/canvas/LazyView";
import { SlicedObject } from "@/components/three/SlicedObject";
import { SlabButton } from "@/components/ui/SlabButton";
import { BRAND_NAME, CONTACT, T } from "@/content/site";
import { estimate, parseStl, sampleGeometry, sliceAt, type StlInfo } from "@/lib/stl";
import { useMachine } from "@/lib/store";
import { usePrintReveal } from "@/lib/usePrintReveal";

const SLICE_SECONDS = 3.2;

function SlicePreview({ info, start }: { info: StlInfo; start: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [layer, setLayer] = useState(0);
  const LAYERS = 120;

  useEffect(() => {
    const c = cv.current!;
    const ctx = c.getContext("2d")!;
    const S = c.width;
    const pos = info.geometry.attributes.position.array as Float32Array;
    const bb = info.geometry.boundingBox!;
    const span = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 1.15;
    const map = (x: number, z: number): [number, number] => [S / 2 + (x / span) * S, S / 2 + (z / span) * S];
    const segs: number[] = [];
    ctx.fillStyle = "#0B0B0C";
    ctx.fillRect(0, 0, S, S);
    let raf = 0, last = -1;
    const loop = () => {
      const p = Math.min(1, (performance.now() - start) / 1000 / SLICE_SECONDS);
      const L = Math.floor(p * (LAYERS - 1));
      if (L !== last) {
        last = L;
        // fade previous layers (they "cool" to grey)
        ctx.fillStyle = "rgba(11,11,12,0.22)";
        ctx.fillRect(0, 0, S, S);
        const h = bb.min.y + ((L + 0.5) / LAYERS) * (bb.max.y - bb.min.y);
        sliceAt(pos, h, segs);
        ctx.strokeStyle = p >= 1 ? "#3EE6D1" : "#FF5A1F";
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 6;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i < segs.length; i += 4) {
          const a = map(segs[i], segs[i + 1]), b = map(segs[i + 2], segs[i + 3]);
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
        setLayer(L + 1);
      }
      if (p < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [info, start]);

  return (
    <div className="slice2d">
      <canvas ref={cv} width={320} height={320} aria-hidden="true" />
      <span className="mono slice2d__label">LAYER {String(layer).padStart(3, "0")} / {LAYERS}</span>
    </div>
  );
}

export function FinalCTA() {
  const ref = useRef<HTMLElement>(null);
  usePrintReveal(ref);
  const lang = useMachine((s) => s.lang);
  const complete = useMachine((s) => s.complete);
  const t = T[lang];
  const [info, setInfo] = useState<StlInfo | null>(null);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [over, setOver] = useState(false);
  const [start, setStart] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async (file: File) => {
    setErr("");
    try {
      if (file.size > 80 * 1024 * 1024) throw new Error("File too large for the browser preview (max 80 MB).");
      const parsed = parseStl(await file.arrayBuffer());
      setInfo(parsed);
      setName(file.name);
      setStart(performance.now());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not read file.");
    }
  }, []);

  const progress = () => (start ? (performance.now() - start) / 1000 / SLICE_SECONDS : 0);
  const est = info ? estimate(info.volumeCm3) : null;

  return (
    <section id="quote" ref={ref} className={`section final ${complete ? "is-complete" : ""}`} aria-labelledby="final-title">
      <div data-zhop>
        <header className="section__head">
          <p className="kicker mono" data-print>{t.finalKicker}</p>
          <h2 id="final-title" className="display h2 final__title" data-print>{t.finalTitle}</h2>
        </header>

        <div className="final__grid">
          <div
            className={`drop ${over ? "is-over" : ""} ${info ? "has-file" : ""}`}
            data-print
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) load(f);
            }}
          >
            {!info ? (
              <div className="drop__empty">
                <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true" className="drop__icon">
                  <path d="M32 6 L56 20 L56 44 L32 58 L8 44 L8 20 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  <path d="M8 20 L32 34 L56 20 M32 34 L32 58" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                <p className="display">{t.dropHere}</p>
                <p className="mono drop__or">{t.dropOr}</p>
                <div className="drop__btns">
                  <button type="button" className="chip chip--hot" onClick={() => input.current?.click()}>{t.browse}</button>
                  <button type="button" className="chip" onClick={() => { setInfo(sampleGeometry()); setName("sample-knot.stl"); setStart(performance.now()); }}>
                    {t.sample}
                  </button>
                </div>
                <input
                  ref={input}
                  type="file"
                  accept=".stl,model/stl,application/sla"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); e.target.value = ""; }}
                />
                {err && <p className="drop__err mono" role="alert">{err}</p>}
              </div>
            ) : (
              <div className="drop__result">
                <LazyView
                  className="drop__view"
                  ahead={0}
                  camera={{ position: [0, 1.0, 2.1], fov: 34, target: [0, 0.4, 0] }}
                  label={`Slicing preview of ${name}`}
                >
                  <SlicedObject key={start} geometry={info.geometry} color="#EDE8DF" progress={progress} layers={120} spin={0.3} />
                </LazyView>
                <SlicePreview info={info} start={start} />
                <dl className="drop__stats mono">
                  <div><dt>FILE</dt><dd>{name}</dd></div>
                  <div><dt>{t.dims}</dt><dd>{info.size.x.toFixed(1)} × {info.size.y.toFixed(1)} × {info.size.z.toFixed(1)} mm</dd></div>
                  <div><dt>{t.volume}</dt><dd>{info.volumeCm3.toFixed(1)} cm³</dd></div>
                  <div><dt>{t.tris}</dt><dd>{info.triangles.toLocaleString()}</dd></div>
                  <div><dt>{t.est}</dt><dd>{est!.time}</dd></div>
                  <div className="drop__price"><dt>{t.estimate}</dt><dd>${est!.price.toFixed(2)}</dd></div>
                </dl>
                <div className="drop__actions">
                  <SlabButton href={`mailto:${CONTACT.email}?subject=${encodeURIComponent("Quote: " + name)}`}>{t.requestQuote}</SlabButton>
                  <button type="button" className="chip" onClick={() => { setInfo(null); setName(""); }}>↺</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <footer className="footer" data-print>
        <div className="footer__brand display">{BRAND_NAME}</div>
        <div className="footer__cols mono">
          <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
          <a href={`tel:${CONTACT.phone.replace(/\s/g, "")}`}>{CONTACT.phone}</a>
          <span>{CONTACT.address}</span>
          <span>
            <a href={CONTACT.instagram} rel="noopener noreferrer">Instagram</a> · <a href={CONTACT.linkedin} rel="noopener noreferrer">LinkedIn</a>
          </span>
        </div>
        <p className="footer__note mono">
          {t.footer} · © {new Date().getFullYear()} {BRAND_NAME}. {t.rights}
        </p>
        <p className="footer__gcode mono" aria-hidden="true">M104 S0 ; nozzle off · M140 S0 ; bed off · G28 X ; park · M84 ; motors off</p>
      </footer>
    </section>
  );
}
