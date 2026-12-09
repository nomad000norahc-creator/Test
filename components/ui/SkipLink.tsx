"use client";
import { T } from "@/content/site";
import { useMachine } from "@/lib/store";

export function SkipLink() {
  const lang = useMachine((s) => s.lang);
  return (
    <a className="skip-link" href="#services">
      {T[lang].skip}
    </a>
  );
}
