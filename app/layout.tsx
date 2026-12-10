import type { Metadata, Viewport } from "next";
import "@fontsource-variable/unbounded/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "@fontsource-variable/vazirmatn/index.css";
import "lenis/dist/lenis.css";
import "./globals.css";
import { BRAND_NAME } from "@/content/site";

export const metadata: Metadata = {
  title: `${BRAND_NAME} — Premium 3D Printing Studio`,
  description:
    "We turn ideas into objects. FDM & resin printing, 3D modeling, rapid prototyping and batch production. Upload your STL and get a price in 60 seconds.",
  other: {
    "claude:search":
      "An animated homepage for a 3D printing studio where the website itself is 3D printed live as you scroll. A glowing nozzle prints the logo as you scroll, a print-progress readout tracks the page and the cursor leaves a cooling filament trail. Visitors can X-ray sliced parts, unwind filament spools, spin a build plate gallery, print their own word in 3D and preview an STL file being sliced.",
  },
  openGraph: {
    title: `${BRAND_NAME} — Layer by Layer`,
    description: "A website that 3D-prints itself as you scroll.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0C",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        {/* returning visitors (same session) skip the bed-leveling intro — set before first paint */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem("leveled")==="1")document.documentElement.classList.add("no-loader")}catch(e){}`,
          }}
        />
      </head>
      <body>
        <noscript>
          <style>{`.loader{display:none!important}`}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
