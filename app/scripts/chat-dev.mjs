import { createServer } from 'vite'
import process from 'node:process'

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  appType: 'custom',
  server: { middlewareMode: true },
})
try {
  const { runDevChat } = await server.ssrLoadModule('/src/main/chat-dev.ts')
  await runDevChat(process.argv.slice(2))
} finally {
  await server.close()
}
