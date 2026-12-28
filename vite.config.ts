import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative base: the same build works under /lasttoken/ on GitHub Pages,
  // on a custom domain and inside a Capacitor web view.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 120_000 },
});
