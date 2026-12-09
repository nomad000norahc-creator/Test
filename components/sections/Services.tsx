"use client";
/**
 * 4 · SERVICES — sliced objects.
 * Each card's part is printed bottom-up as the card scrolls in (scrubbed, so
 * scrolling back un-prints it). Hover / focus / tap → X-ray slice view: a
 * horizontal plane sweeps through, the cap shows the internal infill in cyan
 * and the part above turns into a ghost wireframe.
 */
import { useRef, useState } from "react";
import { LazyView } from "@/components/canvas/LazyView";
import { SlicedObject } from "@/components/three/SlicedObject";
import { getShape } from "@/components/three/objects";
import { SERVICES, T, type Service } from "@/content/site";
import { useMachine } from "@/lib/store";
import { usePrintReveal } from "@/lib/usePrintReveal";

const COLORS: Record<string, string> = { fdm: "#EDE8DF", sla: "#9FD8FF", modeling: "#EDE8DF", prototyping: "#FF7A45", batch: "#D9D3C7" };

function ServiceCard({ s, index }: { s: Service; index: number }) {
  const lang = useMachine((st) => st.lang);
  const coarse = useMachine((st) => st.coarsePointer);
  const reduced = useMachine((st) => st.reducedMotion);
  const t = T[lang];
  const card = useRef<HTMLElement>(null);
  const [xray, setXray] = useState(false);

  // scroll-scrubbed print progress, read every frame by the 3D scene
  const progress = () => {
    if (reduced) return 1;
    const el = card.current;
    if (!el) return 0;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    return (vh * 0.98 - r.top) / (vh * 0.55);
  };

  return (
    <article
      ref={card}
      className={`svc ${xray ? "is-xray" : ""}`}
      data-print
      data-cursor="hover"
      tabIndex={0}
      aria-describedby={`svc-stats-${s.id}`}
      onPointerEnter={(e) => e.pointerType === "mouse" && setXray(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setXray(false)}
      onClick={() => coarse && setXray((v) => !v)}
      onFocus={() => setXray(true)}
      onBlur={() => setXray(false)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setXray((v) => !v); } }}
    >
      <div className="svc__index mono">0{index + 1}</div>
      <LazyView
        className="svc__view"
        camera={{ position: [0, 0.95, 2.25], fov: 32, target: [0, 0.42, 0] }}
        label={`${s.title[lang]} — 3D sliced preview`}
      >
        <SlicedObject
          geometry={getShape(s.shape)}
          color={COLORS[s.id] ?? "#EDE8DF"}
          infill={s.infill}
          progress={progress}
          xray={xray}
          spin={0.25}
          roughness={s.id === "sla" ? 0.15 : 0.55}
          metalness={s.id === "sla" ? 0.1 : 0.02}
        />
      </LazyView>
      <div className="svc__xray mono" id={`svc-stats-${s.id}`} aria-live="polite">
        <span className="svc__xray-tag">X-RAY</span>
        {t.infill} {s.stats.infill}% · {s.stats.walls} {t.walls} · {s.stats.time}
      </div>
      <h3 className="svc__title display">{s.title[lang]}</h3>
      <p className="svc__body">{s.body[lang]}</p>
    </article>
  );
}

export function Services() {
  const ref = useRef<HTMLElement>(null);
  usePrintReveal(ref);
  const lang = useMachine((s) => s.lang);
  const coarse = useMachine((s) => s.coarsePointer);
  const t = T[lang];
  return (
    <section id="services" ref={ref} className="section services" aria-labelledby="services-title">
      <div data-zhop>
        <header className="section__head">
          <p className="kicker mono" data-print>{t.servicesKicker}</p>
          <h2 id="services-title" className="display h2" data-print>{t.servicesTitle}</h2>
          <p className="hint mono" data-print>{coarse ? t.servicesHintTouch : t.servicesHint}</p>
        </header>
        <div className="svc-grid">
          {SERVICES.map((s, i) => <ServiceCard key={s.id} s={s} index={i} />)}
        </div>
      </div>
    </section>
  );
}
