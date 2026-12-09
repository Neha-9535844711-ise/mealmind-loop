// Vite build and Vitest test configuration.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths so the built app also works under the GitHub Pages sub-path.
  base: './',
  // Dev server stays on the loopback interface with CORS disabled (no wide-open access).
  server: { host: '127.0.0.1', cors: false },
  build: { outDir: 'dist', sourcemap: false },
  test: {
    // jsdom provides localStorage and document for the storage and DOM-aware modules.
    environment: 'jsdom',
    include: ['tests/**/*.test.js'],
  },
});