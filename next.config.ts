import type { NextConfig } from "next";

/**
 * STATIC_EXPORT=1 npm run build  → fully static site in ./out with relative
 * asset paths, so it can be hosted from any sub-folder (or opened as a preview).
 */
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // three.js ships ESM; transpiling keeps tree-shaking predictable across bundlers.
  transpilePackages: ["three"],
  ...(staticExport ? { output: "export", assetPrefix: ".", images: { unoptimized: true } } : {}),
};

export default nextConfig;
