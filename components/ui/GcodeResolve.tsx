"use client";
/**
 * Hero headline.
 * The sentence is real, readable text from the first paint (it is the LCP
 * element); each word rises out of a mask once the machine has booted.
 * Above it, a small decorative G-code line types itself — the "machine" is
 * speaking, but it never stands between the visitor and the message.
 */
import { Fragment, useEffect, useState } from "react";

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
  const [typed, setTyped] = useState(instant ? gcode.length : 0);

  useEffect(() => {
    if (instant) { setTyped(gcode.length); return; }
    if (!start) return;
    setTyped(0);
    let n = 0;
    const id = window.setInterval(() => {
      n++;
      setTyped(n);
      if (n >= gcode.length) window.clearInterval(id);
    }, 32);
    return () => window.clearInterval(id);
  }, [start, instant, gcode]);

  const words = text.split(" ");
  const live = start || instant;

  return (
    <>
      <p className="gres__gcode mono" aria-hidden="true">
        <span>{gcode.slice(0, typed)}</span>
        <i className={typed >= gcode.length ? "is-idle" : ""} />
      </p>
      <Tag className={`gres ${live ? "is-live" : ""} ${instant ? "is-instant" : ""} ${className ?? ""}`}>
        {words.map((w, i) => (
          <Fragment key={i}>
            <span className="gres__w">
              <span style={{ transitionDelay: `${120 + i * 70}ms` }}>{w}</span>
            </span>
            {i < words.length - 1 ? " " : null}
          </Fragment>
        ))}
      </Tag>
    </>
  );
}
