import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` menghasilkan satu berkas dist/index.html yang berdiri sendiri:
// bisa dibuka dengan klik dua kali, tanpa server dan tanpa internet.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  server: { port: 5173, strictPort: true },
  build: {
    target: 'es2022',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
  },
  // Worker klasik: jenis modul ditolak Chrome saat berkasnya dibuka langsung dari disk.
  worker: { format: 'iife' },
});
