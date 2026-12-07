import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// На GitHub Pages приложение живёт в подпапке /NovoStroy/ — относительные пути
// к ассетам делают одну сборку пригодной и для корня домена, и для подпапки.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  // id сборки подставляет scripts/stamp.mjs после vite build; в dev — 'dev'
  define: {
    __BUILD_ID__: JSON.stringify(command === 'build' ? '__BUILD_ID__' : 'dev'),
  },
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
}))
