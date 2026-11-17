import type { StageContext } from './jobs'
import type { AppDatabase } from './database'
import type { Engine } from './engine-scheduler'
import type { LlamaChatRequest, LlamaServer } from './llama-server'
import type { RetrievedPassage } from './retrieval'
import { findQuote } from '../shared/quote-matching'
import { prepareFigurePassages } from './figure-passages'

export interface LedgerClaim {
  figureId?: string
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
  kind?: RetrievedPassage['kind']
  figure_id?: string | null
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

export async function readSourceLedger(deps: { database: AppDatabase; engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'>;
  fitRequest?(engine: Pick<LlamaServer, 'countChatTokens'>, request: LlamaChatRequest): Promise<LlamaChatRequest | undefined> }, ctx: StageContext, input: { sourceIds: string[]; focus?: string; maxClaims: number;
  /** Each page, slide or sheet is asked about on its own, so every one of them can have claims (a deck is read this way). */
  perLocation?: boolean;
  /** Return no claims instead of failing when the Sources give none. */
  allowEmpty?: boolean }): Promise<LedgerClaim[]> {
  ctx.signal.throwIfAborted()
  const focus = input.focus?.trim()
  const claims: Omit<LedgerClaim, 'id'>[] = []
  const batches: { sourceId: string; sourceTitle: string; passages: LedgerPassage[] }[] = []
  for (const sourceId of input.sourceIds) {
    const sourceTitle = deps.database.get('SELECT title FROM sources WHERE id = ?', sourceId)?.title as string
    let passages: LedgerPassage[] = []
    let characters = 0
    for (const row of deps.database.all('SELECT text, location_type, location_number, kind, figure_id FROM passages WHERE source_id = ? ORDER BY rowid', sourceId)) {
      const passage = row as unknown as LedgerPassage
      if (passage.text.length > 14000) throw new Error('A Source passage exceeds the 14,000-character claim ledger batch limit')
      if (passages.length && (characters + passage.text.length > 14000 || input.perLocation && passage.location_number !== passages.at(-1)!.location_number)) {
        batches.push({ sourceId, sourceTitle, passages })
        passages = []
        characters = 0
      }
      passages.push(passage)
      characters += passage.text.length
    }
    if (passages.length) batches.push({ sourceId, sourceTitle, passages })
  }
  for (const [batchIndex, { sourceId, sourceTitle, passages: batch }] of batches.entries()) {
    ctx.signal.throwIfAborted()
    const { passages, hints } = prepareFigurePassages(deps.database, batch.map(passage => ({
      sourceId, text: passage.text, kind: passage.kind, ...(passage.figure_id ? { figureId: passage.figure_id } : {}),
      location: { type: passage.location_type, number: passage.location_number },
    })))
    const request: LlamaChatRequest = {
      messages: [{ role: 'user', content: [
        ...(focus ? [`The listener wants the episode to focus on: «${focus}». Prefer claims relevant to it; all rules below still apply.`] : []),
        `List the most important specific findings, methods, data and results only as short self-contained claims, using only these passages; never publication dates, authors, affiliations, correspondence, funding, licences or journal details. Each claim must cite a passage id and an exact contiguous quote from that passage containing every name and number it uses. Return at most 12 claims.\n\nPassages:\n${passages.map((passage, index) => `[p${index + 1}] ${passage.text}`).join('\n\n')}${hints}`,
      ].join('\n\n') }],
      temperature: 0, max_tokens: 2048,
      response_format: { type: 'json_schema', json_schema: { name: 'claim_ledger', strict: true, schema: ledgerSchema } },
    }
    const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
      ctx.signal.throwIfAborted()
      const fitted = deps.fitRequest ? await deps.fitRequest(engine, request) : request
      if (!fitted) return { json: { claims: [] }, finishReason: null }
      const promptTokens = deps.fitRequest ? 0 : await engine.countChatTokens(fitted)
      ctx.signal.throwIfAborted()
      if (promptTokens + request.max_tokens! > 8192) throw new Error('Claim ledger batch exceeds the 8192-token context')
      return engine.chat(fitted)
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
        ...(passage.figureId ? { figureId: passage.figureId } : {}),
        location: passage.location,
        passageText: text, quote: text.slice(match.start, match.end), claim: draft.claim })
    }
    ctx.reportProgress((batchIndex + 1) / batches.length, 'Reading your Sources')
  }
  ctx.signal.throwIfAborted()
  if (!claims.length && input.allowEmpty) return []
  if (!claims.length) throw new Error("Couldn't find claims to talk about in the selected Sources.")
  const perSource = input.sourceIds.map(sourceId => claims.filter(claim => claim.sourceId === sourceId))
  const selected: LedgerClaim[] = []
  for (let index = 0; selected.length < input.maxClaims; index++) {
    let added = false
    for (const sourceClaims of perSource) {
      const claim = sourceClaims[index]
      if (!claim) continue
      selected.push({ id: `c${selected.length + 1}`, ...claim })
      added = true
      if (selected.length === input.maxClaims) break
    }
    if (!added) break
  }
  return selected
}
