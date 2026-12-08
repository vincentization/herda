import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// App icon: the "h" of the herda wordmark on the paper background (#f4eee2).
const paper = '#f4eee2'

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0.2, resizeOptions: { background: paper } },
    apple: { ...minimal2023Preset.apple, padding: 0.1, resizeOptions: { background: paper } },
  },
  images: ['public/icon.svg'],
})
