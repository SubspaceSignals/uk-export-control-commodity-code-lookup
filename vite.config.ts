import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/uk-export-control-commodity-code-lookup/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
  },
})