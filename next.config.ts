import type { NextConfig } from "next";

// CF_BUILD=1: the Cloudflare Workers build (npm run build:cf). Workers cannot load native modules or the local models, and the script size is limited (3 MB gzip on the free plan),
// so those modules are replaced by a stub and the features use the remote services (see docs/CLOUDFLARE.md).
const cf = !!process.env.CF_BUILD;
const stub = require("node:path").resolve(__dirname, "lib/cloudflare/unavailable.ts");
const nextConfig: NextConfig = {
  ...(cf ? {
    webpack: (config: { resolve: { alias: Record<string, string> } }) => {
      for (const m of ["@huggingface/transformers", "onnxruntime-node", "onnxruntime-common", "sharp", "pdfkit", "sherpa-onnx-node", "sherpa-onnx-linux-x64", "fontkit", "brotli"]) config.resolve.alias[m] = stub;
      return config;
    },
  } : {}),
  // NEXT_STATIC=1 is used only by scripts/check-static-build.mjs (the Capacitor-ready build, spec 10.6.1).
  ...(process.env.NEXT_STATIC ? { output: "export" as const, images: { unoptimized: true } } : {}),
  // The local embedding model (transformers.js + ONNX) runs inside the API function: keep it out of the bundler
  // and ship only the Linux binaries (the other platforms would exceed the function size limit).
  // Security headers on every response (architecture review, 28/11/2026). The CSP here is the part that cannot break a page (no framing, no plugins, no <base> trick);
  // a script/style policy needs a measured rollout (Report-Only first) because of the map, 3D and WebAssembly parts.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), payment=(), usb=(), microphone=(self), xr-spatial-tracking=(self)" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        ],
      },
    ];
  },
  serverExternalPackages: cf ? [] : ["@huggingface/transformers", "onnxruntime-node", "onnxruntime-common", "sharp", "pdfkit", "sherpa-onnx-node", "sherpa-onnx-linux-x64"],
  // The tracer cannot see the native ONNX runtime (loaded dynamically): include it explicitly, Linux x64 only.
  outputFileTracingIncludes: {
    "/api/v1/teacher/**": ["models/**"],
    "/api/v1/sessions/**": ["node_modules/pdfkit/js/data/**"],
    "/api/v1/visuals/**": ["lib/visuals/refs/**"],
    // free male voice (Piper): model + native runtime, only in the voice function
    "/api/v1/voice/**": ["models/piper/**", "node_modules/sherpa-onnx-node/**", "node_modules/sherpa-onnx-linux-x64/**"],
    "/api/**": [
      "node_modules/onnxruntime-node/package.json",
      "node_modules/onnxruntime-node/dist/**",
      "node_modules/onnxruntime-node/bin/napi-v6/linux/x64/**",
      "node_modules/onnxruntime-common/**",
    ],
  },
  outputFileTracingExcludes: {
    // the voice function runs sherpa-onnx (its own runtime): the Node ONNX runtime used by search would only add weight (function limit: 250 MB)
    "/api/v1/voice/**": ["models/kokoro/**", "models/piper/cadu/**", "node_modules/onnxruntime-node/**", "node_modules/onnxruntime-common/**"],
    "/api/v1/teacher/**": ["models/piper/**", "models/kokoro/**"],
    "/api/**": [
      "node_modules/onnxruntime-node/bin/napi-v6/darwin/**",
      "node_modules/onnxruntime-node/bin/napi-v6/win32/**",
      "node_modules/onnxruntime-node/bin/napi-v6/linux/arm64/**",
      "node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime_providers_cuda.so",
      "node_modules/onnxruntime-node/bin/napi-v6/linux/x64/libonnxruntime_providers_tensorrt.so",
      "node_modules/onnxruntime-web/**",
      "node_modules/@img/sharp-darwin*/**",
      "node_modules/@img/sharp-win32*/**",
      "node_modules/@img/sharp-linuxmusl*/**",
      "node_modules/@img/sharp-libvips-darwin*/**",
      "node_modules/@img/sharp-libvips-linuxmusl*/**",
    ],
  },
};

export default nextConfig;
