import { defineConfig } from 'vitest/config';

export default defineConfig({
  // percorsi relativi: il gioco funziona anche in una sottocartella di GitHub Pages
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 4000, sourcemap: false },
  worker: { format: 'es' },
  server: { host: '127.0.0.1', port: 5173, proxy: { '/ws': { target: 'ws://127.0.0.1:8080', ws: true } } },
  preview: { host: '127.0.0.1', port: 4173 },
  test: { include: ['tests/**/*.test.ts'] },
});
