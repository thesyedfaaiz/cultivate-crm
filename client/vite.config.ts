import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const require = createRequire(import.meta.url)
const clientRoot = path.dirname(fileURLToPath(import.meta.url))
const pdfDistRoot = path.dirname(require.resolve('pdfjs-dist/package.json'))

function syncPdfJsAssets() {
  const destRoot = path.join(clientRoot, 'public', 'pdfjs')
  for (const name of ['standard_fonts', 'cmaps'] as const) {
    const src = path.join(pdfDistRoot, name)
    const dest = path.join(destRoot, name)
    if (!fs.existsSync(src)) continue
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.cpSync(src, dest, { recursive: true, force: true })
  }
}

function pdfJsAssetsPlugin(): Plugin {
  return {
    name: 'cultivate-pdfjs-assets',
    buildStart() {
      syncPdfJsAssets()
    },
    configureServer() {
      syncPdfJsAssets()
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfJsAssetsPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
})