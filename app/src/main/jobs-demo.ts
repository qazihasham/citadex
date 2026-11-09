import type { JobType } from './jobs'

// Registered by the main process only in development builds.
export const demoJobType: JobType = {
  type: 'demo',
  stages: [
    { name: 'prepare', step: 'Preparing' },
    { name: 'write', step: 'Writing the script' },
    { name: 'finish', step: 'Finishing' },
  ].map(stage => ({ ...stage, run: async ctx => {
    for (let tick = 1; tick <= 10; tick++) {
      await new Promise<void>((resolve, reject) => {
        const finish = () => { ctx.signal.removeEventListener('abort', abort); resolve() }
        const timer = setTimeout(finish, 500)
        const abort = () => { clearTimeout(timer); reject(ctx.signal.reason) }
        ctx.signal.addEventListener('abort', abort, { once: true })
        if (ctx.signal.aborted) { ctx.signal.removeEventListener('abort', abort); abort() }
      })
      ctx.reportProgress(tick / 10)
    }
    return { json: { stage: stage.name, input: ctx.input } }
  } })),
}
