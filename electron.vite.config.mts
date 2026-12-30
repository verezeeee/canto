import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { cpSync } from 'node:fs'
import { resolve } from 'node:path'

export default defineConfig({
  // Endereço local para testar a atualização. Vazio em todo pacote de verdade.
  main: { define: { __TEST_FEED__: JSON.stringify(process.env.CANTO_TEST_FEED ?? '') } },
  preload: {},
  renderer: {
    root: 'src/renderer',
    base: './',
    plugins: [
      react(),
      {
        name: 'excalidraw-local',
        // O Excalidraw sempre soma um CDN como reserva das fontes; aqui não sai nada para a rede.
        transform: (code, id) =>
          id.includes('@excalidraw/excalidraw') && code.includes('https://esm.sh/')
            ? { code: code.replaceAll('https://esm.sh/', 'app://canto/'), map: null }
            : null,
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
