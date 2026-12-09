/**
 * 404 — a failed print. The stack shears sideways halfway up: "Layer shift detected."
 * Pure SVG + CSS (no WebGL) so it is instant and works everywhere.
 */
import Link from "next/link";

const LAYERS = 22;

export default function NotFound() {
  return (
    <main className="nf">
      <div className="bed-grid" aria-hidden="true" />
      <svg className="nf__print" viewBox="0 0 420 300" role="img" aria-label="A failed 3D print with shifted layers">
        {Array.from({ length: LAYERS }, (_, i) => {
          const shift = i >= 9 ? 46 + (i >= 15 ? 22 : 0) : 0;
          const y = 270 - i * 9;
          const w = 150 - Math.max(0, i - 14) * 6;
          return (
            <rect
              key={i}
              x={135 + shift + (150 - w) / 2}
              y={y}
              width={w}
              height={7.2}
              rx={3.6}
              className="nf__layer"
              style={{ animationDelay: `${i * 45}ms` }}
            />
          );
        })}
        {/* spaghetti */}
        <path
          className="nf__spaghetti"
          d="M300 70 C 330 40, 360 90, 330 110 S 280 150, 320 170 S 380 160, 360 200 S 300 240, 340 262"
        />
        <g className="nf__nozzle" transform="translate(320 18)">
          <rect x="-14" y="0" width="28" height="18" rx="2" fill="#8d9096" />
          <rect x="-6" y="18" width="12" height="7" fill="#c9a04a" />
          <path d="M-5 25h10l-3 8h-4z" fill="#e0a85a" />
          <circle cx="0" cy="35" r="3" fill="#FF5A1F" />
        </g>
        <line x1="20" y1="279" x2="400" y2="279" stroke="rgba(237,232,223,.25)" />
      </svg>
      <p className="mono nf__code">ERROR 404 · Z 4.4mm · LAYER 9/22</p>
      <h1 className="display nf__title">Layer shift detected.</h1>
      <p className="nf__text">The page you were looking for skipped a few steps. Let&apos;s re-home the axes.</p>
      <Link href="/" className="slab slab--hot">
        <span className="slab__top">G28 · Back home</span>
        <span className="slab__edge" aria-hidden="true" />
        <span className="slab__shadow" aria-hidden="true" />
      </Link>
    </main>
  );
}
