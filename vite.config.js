import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: { '^/api/v1/': process.env.CERTISCHOLAR_CORE_DEV_ORIGIN || 'http://127.0.0.1:8000' },
    port: 3001,
    strictPort: true,
  },
})
