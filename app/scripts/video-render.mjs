import { createServer } from 'vite'
import process from 'node:process'

// Plan, mix and render an existing Job directory. The window itself opens in a child Electron process (see video-render-electron.mjs).
const server = await createServer({ configFile: false, root: process.cwd(), appType: 'custom', server: { middlewareMode: true } })
try {
  const { runDevRender } = await server.ssrLoadModule('/src/main/video-render-dev.ts')
  await runDevRender(process.argv.slice(2))
} finally { await server.close() }
