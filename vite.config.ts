import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base ensures dist/ loads cleanly inside Capacitor Android/iOS WebView and static hosts
  base: './',
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    sourcemap: false,
  },
});
