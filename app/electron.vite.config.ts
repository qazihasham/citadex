import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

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
          output: { format: 'cjs', entryFileNames: 'index.cjs' },
        },
      },
    },
    renderer: {
      plugins: [
        react(),
        {
          name: 'citadex-offline-csp',
          transformIndexHtml(html) {
            return html
              .replace('__CSP_REFRESH__', command === 'serve' ? ` 'sha256-${refreshHash}'` : '')
              .replace('__CSP_CONNECT__', command === 'serve' ? "'self'" : "'none'")
          },
        },
      ],
    },
  }
})
