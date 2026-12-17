// Cấu hình Vite: plugin React/Tailwind, proxy Node/PHP và runtime Qwen cục bộ.
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { qwenRuntimePlugin } from './qwenRuntimePlugin.js'

const demoApiProxy = {
  '/api': {
    target: process.env.VITE_LIVETUBE_API_TARGET || 'http://localhost:3000',
    changeOrigin: true,
  },
}

const phpApiProxy = {
  '/php-api': {
    target: process.env.VITE_LIVETUBE_PHP_API_TARGET || 'http://127.0.0.1:8000',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/php-api/, '/api'),
    configure: (proxy) => {
      proxy.on('proxyReq', (proxyRequest) => {
        const token = process.env.MODERATOR_API_TOKEN
        if (token) proxyRequest.setHeader('Authorization', `Bearer ${token}`)
      })
    },
  },
}

export default defineConfig({
  plugins: [qwenRuntimePlugin(), react(), tailwindcss()],
  server: { proxy: { ...demoApiProxy, ...phpApiProxy } },
  preview: { proxy: { ...demoApiProxy, ...phpApiProxy } },
})
