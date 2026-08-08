import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

// Dev proxy: forward /api and /socket.io to the backend so the browser uses the
// same origin (no CORS dance in dev) and cookies/headers behave.
// HTTPS is enabled so MediaRecorder / getUserMedia work on LAN IPs (secure
// context required). The dev cert is untrusted → accept the browser warning.
export default defineConfig({
  plugins: [react(), tailwindcss(), basicSsl()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', changeOrigin: true, ws: true },
      '/files': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
})
