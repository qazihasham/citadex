import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    ssr: 'src/main/eval-grounding.ts',
    target: 'node24',
    outDir: 'out/eval',
    rolldownOptions: { output: { entryFileNames: 'eval-grounding.js' } },
  },
})
