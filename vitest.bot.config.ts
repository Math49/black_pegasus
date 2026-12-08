import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Essais du service bot sur la base de développement (npm run test:bot).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/bot/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
