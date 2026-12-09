/**
 * Homepage — "Layer by Layer". The visitor is watching a print job:
 * scroll position = Z height, the HUD replaces the scrollbar, the cursor is a
 * hot nozzle and the page ends when the print finishes.
 *
 * All copy is real HTML (SEO + screen readers); WebGL only decorates.
 */
import { AppShell } from "@/components/providers/AppShell";
import { Loader } from "@/components/sections/Loader";
import { Hero } from "@/components/sections/Hero";
import { Services } from "@/components/sections/Services";
import { Materials } from "@/components/sections/Materials";
import { Gallery } from "@/components/sections/Gallery";
import { Process } from "@/components/sections/Process";
import { PrintYourWord } from "@/components/sections/PrintYourWord";
import { FinalCTA } from "@/components/sections/FinalCTA";
import { TopBar } from "@/components/ui/TopBar";
import { ScrollHUD } from "@/components/ui/ScrollHUD";
import { NozzleCursor } from "@/components/ui/NozzleCursor";
import { SkipLink } from "@/components/ui/SkipLink";

export default function Home() {
  return (
    <AppShell>
      <SkipLink />
      <div className="bed-grid" aria-hidden="true" />
      <div className="bed-heat" aria-hidden="true" />
      <TopBar />
      <main id="main" className="page">
        <Hero />
        <Services />
        <Materials />
        <Gallery />
        <Process />
        <PrintYourWord />
        <FinalCTA />
      </main>
      <ScrollHUD />
      <NozzleCursor />
      <Loader />
    </AppShell>
  );
}
