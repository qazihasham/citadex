import { createServer } from 'vite'
import process from 'node:process'

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  appType: 'custom',
  server: { middlewareMode: true },
})
try {
  const { runDevSlides } = await server.ssrLoadModule('/src/main/slides-dev.ts')
  await runDevSlides(process.argv.slice(2))
} finally {
  await server.close()
}
