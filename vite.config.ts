import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    allowedHosts: true,
    cors: true,
    hmr: { clientPort: 443 },
    proxy: {
      '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8099', changeOrigin: true },
    },
  },
  // в dev проксируем /api на локальный сервер (npm run dev:api), чтобы облако работало и при разработке
  preview: { host: '0.0.0.0', allowedHosts: true },
})
