import type { StageContext } from './jobs'
import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaServer } from './llama-server'
import { groundUnits, type Unit } from './grounding'
import { createGroundingLlm } from './grounding-eval'

export async function checkArtifactUnits(
  engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'>,
  ctx: StageContext,
  units: readonly Unit[],
  options: { artifactName: string; step: string; knownNames?: string[]; cleanText?(text: string): string; enabled?: boolean },
) {
  if (options.enabled === false) {
    const result = await groundUnits(units, { verify: async () => { throw new Error('Grounding is disabled') }, repair: async () => { throw new Error('Grounding is disabled') } }, { enabled: false })
    ctx.reportProgress(1, options.step)
    ctx.signal.throwIfAborted()
    return result
  }
  const result = await ctx.runEngine({ engine, execute: async engine => {
    ctx.signal.throwIfAborted()
    // The stage owns the GPU lane; grounding must not re-enter the scheduler.
    const withinStage: Pick<EngineScheduler, 'run'> = { run: work => work.execute(work.engine, () => {}) }
    const groundingEngine: Engine & Pick<LlamaServer, 'chat'> = {
      id: engine.id, device: engine.device,
      isRunning: () => engine.isRunning(), start: () => engine.start(), stop: () => engine.stop(),
      chat: async request => {
        ctx.signal.throwIfAborted()
        const promptTokens = await engine.countChatTokens(request)
        ctx.signal.throwIfAborted()
        if (promptTokens + request.max_tokens! > 8192) throw new Error(`${options.artifactName} grounding call exceeds the 8192-token context`)
        const response = await engine.chat(request)
        ctx.signal.throwIfAborted()
        return response
      },
    }
    const llm = createGroundingLlm(withinStage, groundingEngine, 'claims')
    const cleanText = options.cleanText
    if (cleanText) {
      const repair = llm.repair
      llm.repair = async (...args) => cleanText(await repair(...args))
    }
    return groundUnits(cleanText ? units.map(unit => ({ ...unit, text: cleanText(unit.text) })) : units, llm, {
      repair: true, knownNames: options.knownNames,
      onProgress: fraction => {
        ctx.reportProgress(fraction, options.step)
        ctx.signal.throwIfAborted()
      },
    })
  } })
  ctx.signal.throwIfAborted()
  return result
}
