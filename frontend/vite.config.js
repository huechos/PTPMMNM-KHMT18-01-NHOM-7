// Cấu hình Vite: plugin React/Tailwind, proxy Node/PHP và runtime Qwen cục bộ.
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { qwenRuntimePlugin } from './qwenRuntimePlugin.js'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const moderatorToken = env.MODERATOR_API_TOKEN || process.env.MODERATOR_API_TOKEN

  const demoApiProxy = {
    '/api': {
      target: env.VITE_LIVETUBE_API_TARGET || process.env.VITE_LIVETUBE_API_TARGET || 'http://localhost:3000',
      changeOrigin: true,
    },
  }

  const phpApiProxy = {
    '/php-api': {
      target: env.VITE_LIVETUBE_PHP_API_TARGET || process.env.VITE_LIVETUBE_PHP_API_TARGET || 'http://127.0.0.1:8000',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/php-api/, '/api'),
      configure: (proxy) => {
        proxy.on('proxyReq', (proxyRequest) => {
          if (moderatorToken) proxyRequest.setHeader('Authorization', `Bearer ${moderatorToken}`)
        })
      },
    },
  }

  return {
    plugins: [qwenRuntimePlugin(), react(), tailwindcss()],
    server: { proxy: { ...demoApiProxy, ...phpApiProxy } },
    preview: { proxy: { ...demoApiProxy, ...phpApiProxy } },
  }
})
