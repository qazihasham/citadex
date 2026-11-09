import { createServer } from 'vite'
import process from 'node:process'

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  appType: 'custom',
  server: { middlewareMode: true },
})
try {
  const { runDevImport } = await server.ssrLoadModule('/src/main/import-dev.ts')
  await runDevImport(process.argv.slice(2))
} finally {
  await server.close()
}
