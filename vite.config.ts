import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  // Fester Port, damit herda nicht mit anderen Vite-Projekten auf 5173 kollidiert.
  // Muss zu SITE_URL in convex/lib/env.ts passen (Magic-Link-URLs).
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registered in src/lib/registerSW.ts, which also checks for updates on resume.
      injectRegister: false,
      // Own service worker (src/sw.ts) so it can show Web-Push notifications.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'herda',
        short_name: 'herda',
        description: 'Gruppenreisen planen, ohne 80 Nachrichten im Chat.',
        lang: 'de',
        theme_color: '#f4eee2',
        background_color: '#f4eee2',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
