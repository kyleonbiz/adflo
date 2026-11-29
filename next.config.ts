import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Enforced everywhere: the directives that need no per-request values. The full policy (scripts, styles, connections) is sent
  // report-only by src/proxy.ts on the pages rendered per request (see src/lib/security/csp.ts) until its reports are quiet.
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The text reader for photos and scans runs worker threads and reads its language data from disk.
  serverExternalPackages: ["tesseract.js", "@napi-rs/canvas"],
  // Only a production build needs the files copied next to the route; listing them in development makes the dev server
  // rebuild and reload the page over and over.
  ...(process.env.NODE_ENV === "production"
    ? {
        outputFileTracingIncludes: {
          // Only the engine builds (.js loader + .wasm) are read at run time. The single-file "*.wasm.js" copies are browser
          // bundles that this server code never loads (~25 MB saved), so they are left out.
          "/api/licenses/parse": [
            "./node_modules/tesseract.js/**/*",
            "./node_modules/tesseract.js-core/package.json",
            "./node_modules/tesseract.js-core/index.js",
            "./node_modules/tesseract.js-core/tesseract-core*.wasm",
            ...["", "-lstm", "-simd", "-simd-lstm", "-relaxedsimd", "-relaxedsimd-lstm"].map((v) => `./node_modules/tesseract.js-core/tesseract-core${v}.js`),
            "./node_modules/@tesseract.js-data/eng/4.0.0/**/*",
          ],
        },
        // Vercel runs glibc Linux, so the musl build of the PDF page renderer is never loaded (~33 MB saved per function).
        outputFileTracingExcludes: { "*": ["./node_modules/@napi-rs/canvas-linux-x64-musl/**/*"] },
      }
    : {}),
  // Old shared links to the public demo still work: they now open the same screen inside the app.
  async redirects() {
    return [
      // The bare domain always goes to the www address, where the app and the Control center (/control) live.
      { source: "/:path*", has: [{ type: "host", value: "adflo.pro" }], destination: "https://www.adflo.pro/:path*", permanent: true },
      // On the live site the *.vercel.app addresses only forward to the real domain. API routes are left alone so cron
      // jobs and webhooks that call the deployment address keep working.
      ...(process.env.VERCEL_ENV === "production"
        ? [{ source: "/((?!api/).*)", has: [{ type: "host" as const, value: ".*\\.vercel\\.app" }], destination: "https://www.adflo.pro/$1", permanent: false }]
        : []),
      { source: "/landing", destination: "/", permanent: true },
      { source: "/demo", destination: "/app/overview", permanent: true },
      { source: "/demo/documents", destination: "/app", permanent: true },
      { source: "/demo/:path*", destination: "/app/:path*", permanent: true },
    ];
  },
  async headers() {
    // TEMP DIAGNOSTIC: the probe paths get no config-level Content-Security-Policy.
    const csp = securityHeaders.filter((h) => h.key === "Content-Security-Policy");
    const rest = securityHeaders.filter((h) => h.key !== "Content-Security-Policy");
    return [{ source: "/:path*", headers: rest }, { source: "/((?!trial/zz-echo).*)", headers: csp }];
  },
  turbopack: {
    // The scanned-PDF reader draws pages with a native library; the browser build must never try to load it.
    resolveAlias: { "@napi-rs/canvas": { browser: "./src/lib/empty/native-stub.ts" } },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
