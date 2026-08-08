import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Dev proxy: forward /api and /socket.io to the backend so the browser uses the
// same origin (no CORS dance in dev) and cookies/headers behave.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', changeOrigin: true, ws: true },
      '/files': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
})
