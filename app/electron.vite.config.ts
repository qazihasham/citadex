import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'electron-vite'

const rendererSrc = fileURLToPath(new URL('./src/renderer/src', import.meta.url))

export default defineConfig(({ command }) => {
  // Allow only React's exact refresh preamble in dev, without unsafe-inline.
  const refreshHash = createHash('sha256')
    .update(react.preambleCode.replace('__BASE__', '/'))
    .digest('base64')

  return {
    main: {},
    preload: {
      build: {
        rolldownOptions: {
          // The app's bridge and the hidden video render page's much smaller one.
          input: {
            index: fileURLToPath(new URL('./src/preload/index.ts', import.meta.url)),
            render: fileURLToPath(new URL('./src/preload/render.ts', import.meta.url)),
          },
          output: { format: 'cjs', entryFileNames: '[name].cjs' },
        },
      },
    },
    renderer: {
      build: {
        rolldownOptions: {
          input: {
            index: fileURLToPath(new URL('./src/renderer/index.html', import.meta.url)),
            scene: fileURLToPath(new URL('./src/renderer/scene.html', import.meta.url)),
            render: fileURLToPath(new URL('./src/renderer/render.html', import.meta.url)),
          },
        },
      },
      server: {
        fs: {
          allow: [
            fileURLToPath(new URL('.', import.meta.url)),
            fileURLToPath(new URL('../fixtures/golden', import.meta.url)),
          ],
        },
      },
      resolve: {
        alias: { '@': rendererSrc },
      },
      plugins: [
        react(),
        tailwindcss(),
        {
          name: 'citadex-offline-csp',
          transformIndexHtml(html) {
            return html
              .replace('__CSP_REFRESH__', command === 'serve' ? ` 'sha256-${refreshHash}'` : '')
              .replace('__CSP_CONNECT__', command === 'serve' ? "'self' citadex-media:" : 'citadex-media:')
          },
        },
      ],
    },
  }
})
