import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/** Live model checks for Addy. Separate from `npm test` because it calls the real API and costs a little. Run: npm run eval:assistant */
export default defineConfig({
  resolve: { alias: { "@": r("./src"), "server-only": r("./tests/support/server-only.ts") } },
  test: { include: ["tests/eval/**/*.eval.ts"], environment: "node", testTimeout: 600_000, hookTimeout: 60_000 },
});
