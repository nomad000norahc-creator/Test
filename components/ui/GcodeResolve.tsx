"use client";
/**
 * Types a G-code line, then "resolves" it into the real sentence:
 *   G1 X120 Y45 E2.4  →  We turn ideas into objects.
 * The settled prefix is real text (shaping-safe for Persian); the tail scrambles
 * through machine glyphs. Newly settled characters glow hot and cool down.
 * Screen readers get the final sentence immediately (visually-hidden copy).
 */
import { useEffect, useState } from "react";

const GLYPHS = "G0123456789XYZEF.-;";

export function GcodeResolve({
  gcode,
  text,
  start,
  instant,
  as: Tag = "p",
  className,
}: {
  gcode: string;
  text: string;
  start: boolean;
  instant?: boolean;
  as?: "p" | "h2" | "span";
  className?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "type" | "resolve" | "done">(instant ? "done" : "idle");
  const [typed, setTyped] = useState(0);
  const [settled, setSettled] = useState(0);
  const [noise, setNoise] = useState("");

  useEffect(() => {
    if (instant) { setPhase("done"); return; }
    if (!start) return;
    setPhase("type");
    setTyped(0);
    setSettled(0);
  }, [start, instant, text]);

  useEffect(() => {
    if (phase === "type") {
      if (typed < gcode.length) {
        const id = setTimeout(() => setTyped((n) => n + 1), 38);
        return () => clearTimeout(id);
      }
      const id = setTimeout(() => setPhase("resolve"), 450);
      return () => clearTimeout(id);
    }
    if (phase === "resolve") {
      if (settled >= text.length) { setPhase("done"); return; }
      const id = setTimeout(() => {
        setSettled((n) => Math.min(text.length, n + 1));
        const tail = Math.min(5, text.length - settled - 1);
        let s = "";
        for (let i = 0; i < Math.max(0, tail); i++) s += GLYPHS[(Math.random() * GLYPHS.length) | 0];
        setNoise(s);
      }, 28);
      return () => clearTimeout(id);
    }
  }, [phase, typed, settled, gcode.length, text.length]);

  let content;
  if (phase === "done") content = <span className="gres__final">{text}</span>;
  else if (phase === "idle") content = <span className="gres__ghost">{" "}</span>;
  else if (phase === "type")
    content = (
      <span className="gres__code mono">
        {gcode.slice(0, typed)}
        <span className="gres__caret" />
      </span>
    );
  else {
    const hotFrom = Math.max(0, settled - 4);
    content = (
      <>
        <span className="gres__final">{text.slice(0, hotFrom)}</span>
        <span className="gres__hot">{text.slice(hotFrom, settled)}</span>
        <span className="gres__code mono">{noise}</span>
      </>
    );
  }

  return (
    <Tag className={`gres ${className ?? ""}`}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{content}</span>
    </Tag>
  );
}
