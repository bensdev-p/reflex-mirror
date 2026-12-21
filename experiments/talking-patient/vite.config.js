import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // so the built page works from any folder or kiosk server
  server: { host: '127.0.0.1', port: 5180 },
  // TalkingHead loads some of its own modules by relative URL, so leave it unbundled in dev
  optimizeDeps: { exclude: ['@met4citizen/talkinghead'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
