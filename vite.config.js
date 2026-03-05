import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
    proxy: {
      '/api/skins': {
        target: 'https://raw.githubusercontent.com',
        changeOrigin: true,
        rewrite: () => '/ByMykel/CSGO-API/main/public/api/en/skins.json',
        secure: true,
      },
      '/api/prices': {
        target: 'https://prices.csgotrader.app',
        changeOrigin: true,
        rewrite: () => '/latest/prices_v6.json',
        secure: true,
      },
    },
  },
})
