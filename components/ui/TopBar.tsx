"use client";
import { BRAND_NAME, T } from "@/content/site";
import { machine, useMachine } from "@/lib/store";
import { machineAudio } from "@/lib/audio";
import { scrollToId } from "@/components/providers/AppShell";
import { useEffect, useRef } from "react";

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 6h2.2L8 3.2v9.6L4.7 10H2.5z" fill="currentColor" stroke="none" />
      {on ? (
        <>
          <path d="M10.6 5.6a3.2 3.2 0 0 1 0 4.8" />
          <path d="M12.4 3.9a5.6 5.6 0 0 1 0 8.2" />
        </>
      ) : (
        <path d="M11 6.2l3 3.6M14 6.2l-3 3.6" />
      )}
    </svg>
  );
}

const NAV = [
  { id: "services", en: "Services", fa: "خدمات" },
  { id: "materials", en: "Materials", fa: "مواد" },
  { id: "gallery", en: "Gallery", fa: "گالری" },
  { id: "process", en: "Process", fa: "فرایند" },
  { id: "print-your-word", en: "Print", fa: "چاپ" },
  { id: "quote", en: "Quote", fa: "قیمت" },
] as const;

export function TopBar() {
  const lang = useMachine((s) => s.lang);
  const sound = useMachine((s) => s.sound);
  const t = T[lang];
  const ref = useRef<HTMLElement>(null);

  // solid bar once the page moves, so content never collides with the nav
  useEffect(() => {
    let on = false;
    const check = () => {
      const want = window.scrollY > 24;
      if (want !== on) { on = want; ref.current?.classList.toggle("is-solid", want); }
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  return (
    <header className="topbar" ref={ref}>
      <a href="#top" className="topbar__brand" onClick={(e) => { e.preventDefault(); scrollToId("top"); }}>
        <span className="topbar__dot" aria-hidden="true" />
        {BRAND_NAME}
      </a>
      <nav aria-label="Primary" className="topbar__nav">
        {NAV.map((n) => (
          <a key={n.id} href={`#${n.id}`} onClick={(e) => { e.preventDefault(); scrollToId(n.id); }}>
            {n[lang]}
          </a>
        ))}
      </nav>
      <div className="topbar__tools">
        <button
          type="button"
          className={`chip chip--icon ${sound ? "is-on" : ""}`}
          title={t.sound}
          aria-pressed={sound}
          aria-label={t.sound}
          onClick={() => {
            const next = !sound;
            machine.set({ sound: next });
            machineAudio.setEnabled(next);
          }}
        >
          <SpeakerIcon on={sound} />
        </button>
        <button
          type="button"
          className="chip"
          lang={lang === "en" ? "fa" : "en"}
          onClick={() => machine.set({ lang: lang === "en" ? "fa" : "en" })}
        >
          {t.lang}
        </button>
      </div>
    </header>
  );
}
