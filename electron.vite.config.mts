import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { cpSync } from 'node:fs'
import { resolve } from 'node:path'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    root: 'src/renderer',
    base: './',
    plugins: [
      react(),
      {
        name: 'excalidraw-fonts',
        closeBundle: () =>
          cpSync('node_modules/@excalidraw/excalidraw/dist/prod/fonts', 'out/renderer/fonts', { recursive: true })
      }
    ],
    build: {
      chunkSizeWarningLimit: 5000,
      rollupOptions: {
        input: { badge: resolve('src/renderer/badge.html'), panel: resolve('src/renderer/panel.html') }
      }
    }
  }
})
