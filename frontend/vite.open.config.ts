import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Local open mode: no login UI, proxies to backend on :8001 with AUTH_DISABLED=1
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_AUTH_DISABLED': JSON.stringify('true'),
  },
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
      },
    },
  },
})
