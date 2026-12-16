import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const demoApiProxy = {
  '/api': {
    target: process.env.VITE_LIVETUBE_API_TARGET || 'http://localhost:3000',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: demoApiProxy },
  preview: { proxy: demoApiProxy },
})
