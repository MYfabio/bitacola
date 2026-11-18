import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname),
      // `server-only` llança fora de Next: als tests és un mòdul buit.
      "server-only": path.resolve(import.meta.dirname, "tests/buit.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    setupFiles: ["tests/prepara.ts"],
    // Els tests amb base de dades la comparteixen: un fitxer alhora.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
