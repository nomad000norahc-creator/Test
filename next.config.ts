import type { NextConfig } from "next";

/**
 * STATIC_EXPORT=1 npm run build  → fully static site in ./out with relative
 * asset paths, so it can be hosted from any sub-folder (or opened as a preview).
 * Add BASE_PATH=/repo-name for GitHub Pages: absolute paths keep the toolpath
 * Web Worker loadable (its bootstrap URL is resolved from the site root).
 */
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.BASE_PATH || "";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // three.js ships ESM; transpiling keeps tree-shaking predictable across bundlers.
  transpilePackages: ["three"],
  ...(staticExport
    ? { output: "export", images: { unoptimized: true }, ...(basePath ? { basePath } : { assetPrefix: "." }) }
    : {}),
};

export default nextConfig;
