import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    ssr: 'src/main/eval-retrieval.ts',
    target: 'node24',
    outDir: 'out/eval',
    rolldownOptions: { output: { entryFileNames: 'eval-retrieval.js' } },
  },
})
