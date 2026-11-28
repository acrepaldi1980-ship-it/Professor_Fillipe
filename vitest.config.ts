import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // Vite 8 (Vitest 5) reads tsconfig jsx "preserve" literally; the tests import components, so ask for the automatic runtime.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: { include: ["tests/unit/**/*.test.ts", "lib/**/*.test.ts"] },
});
