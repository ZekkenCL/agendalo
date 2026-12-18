import { defineConfig } from "vitest/config";

// Tests de integración: necesitan DATABASE_URL apuntando a un Postgres con las migraciones aplicadas.
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
