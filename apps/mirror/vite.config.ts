import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@content': `${repoRoot}/content` } },
  // TalkingHead loads some of its own files by relative address, so development must not repackage it.
  optimizeDeps: { exclude: ['@met4citizen/talkinghead'] },
  // The 3D patient is one big file, loaded only when the exam room opens.
  build: { chunkSizeWarningLimit: 2500 },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    fs: { allow: [repoRoot] },
    proxy: { '/api': { target: 'http://127.0.0.1:8000', ws: true } },
  },
})
