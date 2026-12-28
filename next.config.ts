import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components keeps recently visited routes mounted but hidden. Scenes own
  // a WebGL context, so leaving one must unmount it and release its GPU memory.
  cacheComponents: false,
};

export default nextConfig;
