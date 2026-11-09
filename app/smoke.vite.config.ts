import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    ssr: 'src/main/smoke-llm.ts',
    target: 'node24',
    outDir: 'out/smoke',
    rolldownOptions: { output: { entryFileNames: 'smoke-llm.js' } },
  },
})
