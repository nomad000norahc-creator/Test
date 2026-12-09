"use client";
import { BRAND_NAME, T } from "@/content/site";
import { machine, useMachine } from "@/lib/store";
import { machineAudio } from "@/lib/audio";
import { scrollToId } from "@/components/providers/AppShell";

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

  return (
    <header className="topbar">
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
          className={`chip ${sound ? "is-on" : ""}`}
          aria-pressed={sound}
          aria-label={t.sound}
          onClick={() => {
            const next = !sound;
            machine.set({ sound: next });
            machineAudio.setEnabled(next);
          }}
        >
          <span aria-hidden="true">{sound ? "🔊" : "🔈"}</span>
          <span className="chip__label">{t.sound}</span>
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
