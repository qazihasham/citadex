import type { JobType } from './jobs'
import type { AppDatabase } from './database'
import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaChatRequest, LlamaServer } from './llama-server'
import type { Retriever, RetrievedPassage } from './retrieval'
import type { DeepDiveInput } from '../shared/deep-dive'
import { findQuote } from '../shared/quote-matching'

interface DeepDiveDeps {
  database: AppDatabase
  retrieve: Retriever['retrieve']
  engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'>
  scheduler: EngineScheduler
}

interface LedgerClaim {
  id: string
  sourceId: string
  sourceTitle: string
  location: RetrievedPassage['location']
  passageText: string
  quote: string
  claim: string
}

interface DraftClaim { passageId: string; claim: string; quote: string }
interface LedgerPassage {
  text: string
  location_type: LedgerClaim['location']['type']
  location_number: number
}

const ledgerSchema = {
  type: 'object', additionalProperties: false, required: ['claims'], properties: {
    claims: { type: 'array', maxItems: 12, items: {
      type: 'object', additionalProperties: false, required: ['passageId', 'claim', 'quote'], properties: {
        passageId: { type: 'string' }, claim: { type: 'string' }, quote: { type: 'string' },
      },
    } },
  },
}

function parseClaims(value: unknown): DraftClaim[] {
  if (!value || typeof value !== 'object' || !('claims' in value) || !Array.isArray(value.claims) || value.claims.length > 12
    || value.claims.some(claim => !claim || typeof claim !== 'object'
      || typeof claim.passageId !== 'string' || typeof claim.claim !== 'string' || typeof claim.quote !== 'string')) {
    throw new Error('Claim ledger returned invalid claims')
  }
  return value.claims as DraftClaim[]
}

export function createDeepDiveJobType(deps: DeepDiveDeps): JobType {
  return {
    type: 'deep-dive',
    stages: [{
      name: 'ledger', step: 'Reading your Sources',
      run: async ctx => {
        ctx.signal.throwIfAborted()
        const input = ctx.input as DeepDiveInput
        const claims: Omit<LedgerClaim, 'id'>[] = []
        const batches: { sourceId: string; sourceTitle: string; passages: LedgerPassage[] }[] = []
        for (const sourceId of input.sourceIds) {
          const sourceTitle = deps.database.get('SELECT title FROM sources WHERE id = ?', sourceId)?.title as string
          let passages: LedgerPassage[] = []
          let characters = 0
          for (const row of deps.database.all('SELECT text, location_type, location_number FROM passages WHERE source_id = ? ORDER BY rowid', sourceId)) {
            const passage = row as unknown as LedgerPassage
            if (passage.text.length > 14000) throw new Error('A Source passage exceeds the 14,000-character claim ledger batch limit')
            if (passages.length && characters + passage.text.length > 14000) {
              batches.push({ sourceId, sourceTitle, passages })
              passages = []
              characters = 0
            }
            passages.push(passage)
            characters += passage.text.length
          }
          if (passages.length) batches.push({ sourceId, sourceTitle, passages })
        }
        for (const [batchIndex, { sourceId, sourceTitle, passages }] of batches.entries()) {
          ctx.signal.throwIfAborted()
          const request: LlamaChatRequest = {
            messages: [{ role: 'user', content: `List the most important specific findings, methods and numbers as short self-contained claims, using only these passages. Each claim must cite a passage id and an exact contiguous quote from that passage containing every name and number it uses. Return at most 12 claims.\n\nPassages:\n${passages.map((passage, index) => `[p${index + 1}] ${passage.text}`).join('\n\n')}` }],
            temperature: 0, max_tokens: 2048,
            response_format: { type: 'json_schema', json_schema: { name: 'claim_ledger', strict: true, schema: ledgerSchema } },
          }
          const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
            ctx.signal.throwIfAborted()
            const promptTokens = await engine.countChatTokens(request)
            ctx.signal.throwIfAborted()
            if (promptTokens + request.max_tokens! > 8192) throw new Error('Claim ledger batch exceeds the 8192-token context')
            return engine.chat(request)
          } })
          ctx.signal.throwIfAborted()
          if (response.finishReason === 'length') throw new Error('Claim ledger response was truncated')
          for (const draft of parseClaims(response.json)) {
            const passage = passages.find((_passage, index) => draft.passageId === `p${index + 1}`)
            if (!passage) continue
            const text = passage.text
            const match = findQuote(text, draft.quote)
            if (!match) continue
            claims.push({ sourceId, sourceTitle,
              location: { type: passage.location_type, number: passage.location_number },
              passageText: text, quote: text.slice(match.start, match.end), claim: draft.claim })
          }
          ctx.reportProgress((batchIndex + 1) / batches.length, 'Reading your Sources')
        }
        ctx.signal.throwIfAborted()
        if (!claims.length) throw new Error("Couldn't find claims to talk about in the selected Sources.")
        const perSource = input.sourceIds.map(sourceId => claims.filter(claim => claim.sourceId === sourceId))
        const selected: LedgerClaim[] = []
        for (let index = 0; selected.length < input.minutes * 8; index++) {
          let added = false
          for (const sourceClaims of perSource) {
            const claim = sourceClaims[index]
            if (!claim) continue
            selected.push({ id: `c${selected.length + 1}`, ...claim })
            added = true
            if (selected.length === input.minutes * 8) break
          }
          if (!added) break
        }
        return { json: { claims: selected } }
      },
    }, {
      name: 'script', step: 'Writing the script',
      run: async () => { throw new Error('Deep Dive script writing is not built yet.') },
    }],
  }
}
