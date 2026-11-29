import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['vaidya-icon.svg'],
      manifest: {
        name: 'Vaidya Scribe',
        short_name: 'Vaidya Scribe',
        description: 'A voice-first prescription assistant for small clinics.',
        theme_color: '#177a58',
        background_color: '#f5f7f4',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [{ src: '/vaidya-icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
