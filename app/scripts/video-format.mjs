import { createServer } from 'vite'
import process from 'node:process'

// Make the other format of a saved video with the real video-format Job stage and the hidden renderer (see video-render-electron.mjs).
const server = await createServer({ configFile: false, root: process.cwd(), appType: 'custom', server: { middlewareMode: true } })
try {
  const { runDevVideoFormat } = await server.ssrLoadModule('/src/main/video-format-dev.ts')
  await runDevVideoFormat(process.argv.slice(2))
} finally { await server.close() }
