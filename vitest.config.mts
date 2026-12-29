import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["tests/**/*.test.ts"], env: { LOCAL_DB_DIR: "memory://", DATABASE_URL: "" }, hookTimeout: 60000 },
});
