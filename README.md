# Layer by Layer: a homepage that 3D-prints itself

An animated homepage for a premium 3D printing studio (`[BRAND NAME]`). The visitor isn't browsing a site. They're watching a print job.
**Scroll position = Z height.** The hero logo prints as you scroll, a quiet print-progress HUD appears while you move, the cursor leaves a cooling filament trail, and the page ends when the print finishes. Everything else stays calm: native scrollbar and cursor, one-shot reveals, no effect for its own sake.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

Useful URL flags: `?spaghetti=1` shows the (opt-in) spaghetti-failure easter egg, and `?lang=fa` starts in Persian (RTL).
Any unknown path (e.g. `/nope`) shows the 404 page, *"Layer shift detected."*

## Replace the placeholders

Everything editable lives in **`content/site.ts`**:

| What | Where |
| --- | --- |
| Studio name (printed live in the hero, footer, title) | `BRAND_NAME` |
| Email / phone / address / socials | `CONTACT` |
| Service cards (title, copy, shape, infill, X-ray stats) | `SERVICES` |
| Filament spools (colour, physics, render style) | `MATERIALS` |
| Gallery prints + case studies | `GALLERY` |
| All UI copy, EN + FA | `T.en`, `T.fa` |
| Quote pricing formula | `estimate()` in `lib/stl.ts` |

The 3D objects are procedural (`components/three/objects.ts`). Swap any of them for a real model by returning your own `BufferGeometry`. The slice, X-ray and print shaders work on any mesh.

## Architecture

```
app/
  layout.tsx            fonts (Unbounded, JetBrains Mono, Vazirmatn) + metadata
  page.tsx              section order
  not-found.tsx         404: failed print, "Layer shift detected."
  globals.css           design system, print-reveal, HUD, cursor, every section
components/
  providers/AppShell    Lenis + GSAP ScrollTrigger, scroll telemetry, lang/dir, completion state
  canvas/SharedCanvas   the ONE WebGL canvas (drei <View.Port/>)
  canvas/LazyView       DOM slot that mounts its 3D scene only when the section approaches
  three/extrusion.ts    toolpaths → filament bead geometry + reveal/cool-down GLSL
  three/PrintedText     prints any string live (hero + "Print your word")
  three/sliceMaterial   bottom-up print reveal, layer lines, stencil-free X-ray capping
  three/SlicedObject    a part printed by scroll, with the X-ray sweep
  three/Nozzle          procedural hot-end with fake bloom
  three/objects.ts      procedural client prints
  sections/             Loader, Hero, Services, Materials, Gallery, Process, PrintYourWord, FinalCTA
  ui/                   ScrollHUD, NozzleCursor, TopBar, SlabButton, GcodeResolve, SkipLink
lib/
  toolpath.ts           a tiny real slicer for text: SDF walls, gyroid infill, ±45° skins
  stl.ts                STL parser (binary + ASCII), planar slicer, price estimate
  usePrintReveal.ts     one-shot rise-in for DOM blocks (never left half-drawn)
  audio.ts              Web Audio machine sounds (fan hum, stepper ticks, completion beep)
  store.ts              tiny global store (useSyncExternalStore)
```

### How the "real" printing works
* **Hero / Print your word.** The text is rasterised, turned into an exact signed distance field (Felzenszwalb EDT), and contoured with marching squares. That gives an outer wall, then an inner wall, then **gyroid infill** (the true gyroid field, re-evaluated per layer) or **±45° top/bottom skin**. Each layer stacks upward. Every vertex carries its print time, so the shader discards unprinted filament and ramps fresh extrusion from molten `#FF5A1F` down to bone over ~600 ms. Index order equals machine order, so `setDrawRange` grows the print with no per-frame uploads. The nozzle follows the actual toolpath, including travel moves.
* **Services / gallery / STL preview.** The slice material reveals the mesh bottom-up in quantised layers, with a hot band under the active layer. The shading normal is perturbed per layer, so real light rakes across visible layer lines. The X-ray view re-projects back faces onto the cutting plane with a camera ray in object space. This caps the cut and shows the honeycomb or gyroid infill in cyan without a stencil buffer.
* **STL upload.** Files are parsed locally and never uploaded. They are printed in 3D, and a real triangle/plane intersection slicer draws each layer's contour on the 2D toolpath preview.

## Performance and accessibility
* One shared WebGL context. Scenes mount lazily near the viewport, and off-screen views are skipped.
* The hero paints a static SVG of the logo first (LCP), then swaps to WebGL after the first frame.
* Mobile uses coarser toolpaths and fewer layers, tap instead of hover for X-ray, and no cursor trail.
* `prefers-reduced-motion`: no loader, no Lenis, no scroll-scrubbing. Prints are shown finished with a simple fade.
* All copy is real HTML (headings, lists, buttons). Canvases are decorative or labelled, and the gallery has an HTML list of prints.
  Full keyboard support: skip link, focus styles, Enter/Space to X-ray a card or unwind a spool, Esc closes the case study.
* EN/FA toggle with RTL mirroring (layouts and the HUD) and the Vazirmatn font.
