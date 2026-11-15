import { createServer } from 'vite'
import process from 'node:process'

const server = await createServer({ configFile: false, root: process.cwd(), appType: 'custom', server: { middlewareMode: true } })
try {
  const { runDevVideo } = await server.ssrLoadModule('/src/main/video-dev.ts')
  await runDevVideo(process.argv.slice(2))
} finally { await server.close() }
