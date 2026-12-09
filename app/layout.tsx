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
    <html lang="en" dir="ltr">
      <body>
        <noscript>
          <style>{`.loader{display:none!important}`}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
