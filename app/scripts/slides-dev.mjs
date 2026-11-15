import { createServer } from 'vite'
import process from 'node:process'
import { spawn } from 'node:child_process'
import { fileURLToPath, URL } from 'node:url'

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  appType: 'custom',
  server: { middlewareMode: true },
})
let finished
try {
  const { runDevSlides } = await server.ssrLoadModule('/src/main/slides-dev.ts')
  finished = await runDevSlides(process.argv.slice(2))
} finally {
  await server.close()
}

if (finished) {
  process.exitCode = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(new URL('./scene-stills.mjs', import.meta.url)),
      '--deck', finished.deckPath, '--output', finished.stillsDirectory], { stdio: 'inherit', windowsHide: true })
    child.once('error', reject)
    child.once('exit', code => resolve(code ?? 1))
  })
}
