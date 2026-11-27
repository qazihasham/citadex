import { createServer } from 'vite'
import process from 'node:process'

const server = await createServer({ configFile: false, root: process.cwd(), appType: 'custom', server: { middlewareMode: true } })
try {
  const { runQueueDev } = await server.ssrLoadModule('/src/main/queue-dev.ts')
  await runQueueDev(process.argv.slice(2))
} finally { await server.close() }
