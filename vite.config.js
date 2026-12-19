import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// GitHub Pages віддає сайт з /komora/
const base = process.env.BASE_PATH ?? '/komora/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    preact(),
    VitePWA({
      // PK-04: нова версія не перезавантажує сторінку сама — лише плашка «Є нова версія. Оновити» (src/update.js).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'Комора',
        short_name: 'Комора',
        description: 'Тижневий список покупок, який складається сам',
        lang: 'uk',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#E9F1EC',
        theme_color: '#E4EFEA',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 3000000,
        // /komora/next/ і /komora/old/ — окремі збірки зі своїм офлайн-кешем, їх не підміняємо
        navigateFallbackDenylist: base === '/komora/' ? [/^\/komora\/(next|old)\//] : [],
      },
    }),
  ],
  build: {
    target: 'es2020',
    minify: true,
    cssMinify: true,
  },
  test: {
    environment: 'node',
  },
});
