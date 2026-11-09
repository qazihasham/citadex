import type { JobType } from './jobs'

export const deepDiveJobType: JobType = {
  type: 'deep-dive',
  stages: [{
    name: 'script',
    step: 'Writing the script',
    run: async () => { throw new Error('Deep Dive script writing is not built yet.') },
  }],
}
