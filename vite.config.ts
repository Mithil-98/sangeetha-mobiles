import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // During development, requests to /api/... are forwarded to the FastAPI
    // backend. The browser only ever talks to localhost:5173, so the frontend
    // can use short addresses like fetch('/api/products').
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
