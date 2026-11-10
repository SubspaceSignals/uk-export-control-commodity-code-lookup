import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/uk-export-control-commodity-code-lookup/',
  plugins: [react()],
  // Dev server only (npm run dev): localhost, and /api proxied to the local hs-rag-classifier
  // service, so the suggest panel's requests stay same-origin (no CORS on the service).
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
  },
})
