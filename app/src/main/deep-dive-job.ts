import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { JobType } from './jobs'
import type { AppDatabase } from './database'
import type { Engine, EngineScheduler } from './engine-scheduler'
import type { LlamaChatRequest, LlamaServer } from './llama-server'
import type { Retriever, RetrievedPassage } from './retrieval'
import type { DeepDiveInput } from '../shared/deep-dive'
import { findQuote } from '../shared/quote-matching'
import { groundUnits, type Unit } from './grounding'
import { createGroundingLlm } from './grounding-eval'
import { prepareFigurePassages } from './figure-passages'
import { voiceHostTurns, readMonoPcmWav, writeMonoPcmWav, type AudioCppEngine } from './higgs'
import { getVoiceReference } from './line-up'
import { addFillers, turnGaps } from './deep-dive-delivery'
import type { Artifacts } from './artifacts'

interface DeepDiveDeps {
  artifacts: Pick<Artifacts, 'savePodcast'>
  database: AppDatabase
  retrieve: Retriever['retrieve']
  engine: Engine & Pick<LlamaServer, 'chat' | 'countChatTokens'>
  scheduler: EngineScheduler
  audioEngine: Engine & Pick<AudioCppEngine, 'run'>
  voicesDirectory: string
  voiceHostTurns?: typeof voiceHostTurns
}

interface CheckedTurn { slot: number; voiceName: string; units: (Unit & { fixed?: boolean })[] }
interface VoicedTurn { slot: number; clipFile: string; duration: number }

interface LedgerClaim {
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

type DeepDiveJobInput = Omit<DeepDiveInput, 'lineUp'> & {
  lineUp: { hosts: (DeepDiveInput['lineUp']['hosts'][number] & {
    voiceName: string; roleName: string; roleInstructions: string
  })[] }
}

interface DraftTurn {
  slot: number
  units: { kind: 'factual' | 'connective'; text: string; claimIds: string[] }[]
}

function spokenWords(turns: DraftTurn[]): number {
  return turns.reduce((total, turn) => total + turn.units.reduce((words, unit) => words + (unit.text.match(/\S+/g)?.length ?? 0), 0), 0)
}

// Real runs measure Higgs at 125 spoken words/minute and grounding at an 85% shipped-script ratio.
const SPOKEN_WORDS_PER_MINUTE = 125
const EXPECTED_SHIP_RATIO = 0.85
const MAX_VOICE_CHUNK_WORDS = 60

function wordCount(text: string): number {
  return text.match(/\S+/g)?.length ?? 0
}

function splitLongSentence(sentence: string): string[] {
  const chunks: string[] = []
  let remaining = sentence.trim()
  while (wordCount(remaining) > MAX_VOICE_CHUNK_WORDS) {
    const words = [...remaining.matchAll(/\S+/g)]
    const limit = words[MAX_VOICE_CHUNK_WORDS - 1].index! + words[MAX_VOICE_CHUNK_WORDS - 1][0].length
    const comma = remaining.lastIndexOf(',', limit)
    const end = comma >= 0 ? comma + 1 : limit
    chunks.push(remaining.slice(0, end).trim())
    remaining = remaining.slice(end).trim()
  }
  if (remaining) chunks.push(remaining)
  return chunks
}

function splitLongUnit(text: string): string[] {
  const sentences = text.trim().split(/(?<=[.!?])\s+/)
  const chunks: string[] = []
  let current = ''
  for (const sentence of sentences) {
    const parts = wordCount(sentence) > MAX_VOICE_CHUNK_WORDS ? splitLongSentence(sentence) : [sentence]
    for (const part of parts) {
      if (current && wordCount(`${current} ${part}`) > MAX_VOICE_CHUNK_WORDS) {
        chunks.push(current)
        current = ''
      }
      if (wordCount(part) > MAX_VOICE_CHUNK_WORDS) {
        chunks.push(part)
      } else {
        current = current ? `${current} ${part}` : part
      }
    }
  }
  if (current) chunks.push(current)
  return chunks
}

function chunkTurn(units: Unit[]): string[] {
  const chunks: string[] = []
  let current: string[] = []
  let currentWords = 0
  const flush = () => {
    if (current.length) chunks.push(current.join(' '))
    current = []
    currentWords = 0
  }
  for (const unit of units) {
    const count = wordCount(unit.text)
    if (count > MAX_VOICE_CHUNK_WORDS) {
      flush()
      chunks.push(...splitLongUnit(unit.text))
    } else if (currentWords + count > MAX_VOICE_CHUNK_WORDS) {
      flush()
      current.push(unit.text)
      currentWords = count
    } else {
      current.push(unit.text)
      currentWords += count
    }
  }
  flush()
  return chunks
}

function parseTurns(value: unknown, hosts: DeepDiveJobInput['lineUp']['hosts']): DraftTurn[] {
  if (!value || typeof value !== 'object' || !('turns' in value) || !Array.isArray(value.turns)) {
    throw new Error('Deep Dive script returned invalid turns: turns must be an array')
  }
  if (value.turns.length === 0) throw new Error('Deep Dive script returned invalid turns: turns must contain at least one turn')
  for (const [turnIndex, turn] of value.turns.entries()) {
    if (!turn || typeof turn !== 'object') {
      throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} must be an object`)
    }
    if (typeof turn.speaker !== 'string') {
      throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} speaker must be a Voice name`)
    }
    const speaker = hosts.find(host => host.voiceName === turn.speaker)
    if (!speaker) {
      throw new Error(`Deep Dive script returned invalid turns: speaker ${turn.speaker} is not in the Line-up`)
    }
    if (!Array.isArray(turn.units)) {
      throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} Units must be an array`)
    }
    if (turn.units.length === 0) {
      throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} must contain at least one Unit`)
    }
    for (const [unitIndex, unit] of turn.units.entries()) {
      if (!unit || typeof unit !== 'object') {
        throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} Unit ${unitIndex + 1} must be an object`)
      }
      if (!['factual', 'connective'].includes(unit.kind)) {
        throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} Unit ${unitIndex + 1} has an invalid kind`)
      }
      if (typeof unit.text !== 'string') {
        throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} Unit ${unitIndex + 1} text must be a string`)
      }
      if (!Array.isArray(unit.claimIds) || unit.claimIds.some((id: unknown) => typeof id !== 'string')) {
        throw new Error(`Deep Dive script returned invalid turns: turn ${turnIndex + 1} Unit ${unitIndex + 1} claim ids must be strings`)
      }
    }
  }
  return value.turns.map((turn: { speaker: string; units: DraftTurn['units'] }) => {
    const speaker = hosts.find(host => host.voiceName === turn.speaker)!
    const ownName = new RegExp(`^${speaker.voiceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},\\s*(\\S)`, 'i')
    return {
      slot: speaker.slot,
      units: turn.units.map((unit, unitIndex) => ({
        ...unit,
        text: unitIndex === 0 ? unit.text.replace(ownName, (_, first: string) => first.toUpperCase()) : unit.text,
      })),
    }
  })
}

function scriptSchema(hosts: DeepDiveJobInput['lineUp']['hosts']) {
  return { type: 'object', additionalProperties: false, required: ['turns'], properties: {
    turns: { type: 'array', minItems: 1, items: {
      type: 'object', additionalProperties: false, required: ['speaker', 'units'], properties: {
        speaker: { type: 'string', enum: hosts.map(host => host.voiceName) },
        units: { type: 'array', minItems: 1, maxItems: 3, items: {
          type: 'object', additionalProperties: false, required: ['kind', 'text', 'claimIds'], properties: {
            kind: { type: 'string', enum: ['factual', 'connective'] }, text: { type: 'string' },
            claimIds: { type: 'array', items: { type: 'string' } },
          },
        } },
      },
    } },
  } }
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
              ...(passage.figureId ? { figureId: passage.figureId } : {}),
              location: passage.location,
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
      run: async ctx => {
        ctx.signal.throwIfAborted()
        const input = ctx.input as DeepDiveJobInput
        const focus = input.focus?.trim()
        const { claims } = JSON.parse(await readFile(ctx.outputPaths[0], 'utf8')) as { claims: LedgerClaim[] }
        const target = Math.round(input.minutes * SPOKEN_WORDS_PER_MINUTE / EXPECTED_SHIP_RATIO)
        const sectionCount = Math.ceil(target / 350)
        const sections: DraftTurn[][] = []
        const writeSection = async (index: number, words: number, retried = false, shortfall?: { words: number; claims: number }, firstDraft?: DraftTurn[]): Promise<DraftTurn[]> => {
          ctx.signal.throwIfAborted()
          const used = new Set(sections.flatMap(section => section.flatMap(turn => turn.units.flatMap(unit => unit.claimIds))))
          const assigned = index < sectionCount
            ? claims.slice(Math.floor(index * claims.length / sectionCount), Math.floor((index + 1) * claims.length / sectionCount))
            : claims.filter(claim => !used.has(claim.id))
          const request: LlamaChatRequest = {
            messages: [{ role: 'user', content: [
              'Factual Units state only what their claims say and list those claim ids.',
              'Connective Units are short reactions or questions of at most about 15 words that add no information. For example: “Wait, how does that work?”, “That’s a big jump.”, “So what changed?”. Restating or paraphrasing a finding belongs in a factual Unit with claim ids. A connective Unit never mentions a number, name, method, dataset or anything else from the Sources, and never repeats or presupposes a finding. Examples: “How does that work?”, “Go on.”, “Why does that matter?”, “Interesting.”, “What did they find?”, “Say more about that.” Grounding rules always win over Role instructions.',
              ...(focus ? [`The listener wants the episode to focus on: «${focus}». Give this angle the most time and open by naming it.`] : []),
              ...input.lineUp.hosts.map(host => `Host ${host.slot}, ${host.voiceName}: ${host.roleName}. ${host.roleInstructions}`),
              "Hosts call each other by Voice name, in a natural, lively conversation with short reactions and questions.",
              "A Host never says their own name; when addressing someone, use another Host's name.",
              `Use short turns of one to three sentences that alternate between Hosts, with the other Host reacting or asking before the next fact. Write at least ${Math.round(words / 45)} turns; no Host may take two turns in a row.`,
              'Do not write a welcome or sign-off; these are added after checking the script.',
              `Write section ${index + 1} of ${Math.max(sectionCount, index + 1)}, targeting ${words} spoken words. Return turns for the Line-up as Units.`,
              ...(shortfall ? [`The previous draft was short by ${shortfall.words} words and ${shortfall.claims} claims. Use the assigned claims and reach the word target.`] : []),
              `Claims:\n${JSON.stringify(assigned.map(({ id, claim }) => ({ id, claim })))}`,
              `Previous turns (continuity only, not evidence):\n${JSON.stringify(sections[index - 1]?.slice(-3) ?? [])}`,
            ].filter(Boolean).join('\n\n') }],
            temperature: 0.7, max_tokens: 3072,
            response_format: { type: 'json_schema', json_schema: { name: 'deep_dive_script', strict: true, schema: scriptSchema(input.lineUp.hosts) } },
          }
          let turns: DraftTurn[]
          try {
            const response = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
              ctx.signal.throwIfAborted()
              const promptTokens = await engine.countChatTokens(request)
              ctx.signal.throwIfAborted()
              const availableTokens = 8192 - promptTokens
              if (availableTokens < 2048) throw new Error('Deep Dive script section exceeds the 8192-token context')
              request.max_tokens = Math.min(request.max_tokens!, availableTokens)
              return engine.chat(request)
            } })
            ctx.signal.throwIfAborted()
            if (response.finishReason === 'length') throw new Error('Deep Dive script response was truncated')
            turns = parseTurns(response.json, input.lineUp.hosts)
          } catch (error) {
            if (ctx.signal.aborted) throw error
            if (firstDraft && (error instanceof SyntaxError || error instanceof Error && (error.message.startsWith('Deep Dive script returned invalid turns:')
              || error.message === 'Deep Dive script response was truncated'))) return firstDraft
            if (!retried && (error instanceof Error && (error.message.startsWith('Deep Dive script returned invalid turns:')
              || error.message === 'Deep Dive script response was truncated'))) return writeSection(index, words, true)
            throw error
          }
          const previousSlot = sections[index - 1]?.at(-1)?.slot
          const repeatedHost = turns.some((turn, turnIndex) => turn.slot === (turnIndex ? turns[turnIndex - 1].slot : previousSlot))
          const usedClaims = new Set(turns.flatMap(turn => turn.units.flatMap(unit => unit.claimIds)).filter(id => assigned.some(claim => claim.id === id)))
          const missingWords = Math.max(0, words - spokenWords(turns))
          const missingClaims = assigned.length - usedClaims.size
          const underflow = spokenWords(turns) < words * 0.7 || (assigned.length > 0 && usedClaims.size < assigned.length * 0.8)
          if (!retried && (turns.length < Math.round(words / 45) || repeatedHost || underflow)) {
            return writeSection(index, words, true, underflow ? { words: missingWords, claims: missingClaims } : undefined, turns)
          }
          return turns
        }
        for (let index = 0; index < sectionCount; index++) {
          sections.push(await writeSection(index, Math.round(target / sectionCount)))
          ctx.reportProgress((index + 1) / sectionCount, 'Writing the script')
        }
        const minimum = Math.round(target * 0.9)
        const extraLimit = Math.ceil(sectionCount / 2)
        for (let extra = 0; extra < extraLimit && spokenWords(sections.flat()) < minimum; extra++) {
          const written = spokenWords(sections.flat())
          const unusedClaims = claims.some(claim => !sections.flat().some(turn => turn.units.some(unit => unit.claimIds.includes(claim.id))))
          if (!unusedClaims || written >= target) break
          sections.push(await writeSection(sections.length, Math.min(350, target - written)))
        }
        return { json: { turns: sections.flat().map(turn => ({
          slot: turn.slot, voiceName: input.lineUp.hosts.find(host => host.slot === turn.slot)!.voiceName,
          units: turn.units.map(unit => ({
            id: randomUUID(), kind: unit.kind, text: unit.text,
            citations: unit.claimIds.flatMap(id => {
              const claim = claims.find(claim => claim.id === id)
              return claim ? [{ sourceId: claim.sourceId, ...(claim.figureId ? { figureId: claim.figureId } : {}), passage: { page: claim.location.number, text: claim.passageText }, quote: claim.quote }] : []
            }),
          })),
        })) } }
      },
    }, {
      name: 'grounding', step: 'Checking the script',
      run: async ctx => {
        ctx.signal.throwIfAborted()
        const input = ctx.input as DeepDiveJobInput
        const { turns } = JSON.parse(await readFile(ctx.outputPaths[1], 'utf8')) as {
          turns: { slot: number; voiceName: string; units: Unit[] }[]
        }
        const grounded = await ctx.runEngine({ engine: deps.engine, execute: async engine => {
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
              if (promptTokens + request.max_tokens! > 8192) throw new Error('Deep Dive grounding call exceeds the 8192-token context')
              const response = await engine.chat(request)
              ctx.signal.throwIfAborted()
              return response
            },
          }
          return groundUnits(turns.flatMap(turn => turn.units), createGroundingLlm(withinStage, groundingEngine, 'claims'), {
            repair: true, knownNames: ['Citadex', ...input.lineUp.hosts.map(host => host.voiceName)],
            onProgress: fraction => {
              ctx.reportProgress(fraction, 'Checking the script')
              ctx.signal.throwIfAborted()
            },
          })
        } })
        ctx.signal.throwIfAborted()
        if (!grounded.units.some(unit => unit.kind === 'factual')) {
          throw new Error('Every line was cut by the checks. Try more Sources or a shorter length.')
        }
        const units = new Map(grounded.units.map(unit => [unit.id, unit]))
        const checkedTurns: CheckedTurn[] = []
        const connectivePhrases = ['How does that work?', 'Go on.', 'Why does that matter?', 'Interesting.', 'What did they find?', 'Say more about that.']
        let connectivePhraseIndex = 0
        for (const [turnIndex, turn] of turns.entries()) {
          const kept = turn.units.flatMap(unit => units.has(unit.id) ? [units.get(unit.id)!] : [])
          if (!kept.length) {
            const previous = checkedTurns.at(-1)
            const next = turns.slice(turnIndex + 1).find(candidate => candidate.units.some(unit => units.has(unit.id)))
            if (previous && next && previous.slot === next.slot && previous.slot !== turn.slot) {
              checkedTurns.push({ ...turn, units: [{
                id: randomUUID(), kind: 'connective', text: connectivePhrases[connectivePhraseIndex++ % connectivePhrases.length], citations: [], fixed: true,
              }] })
            }
            continue
          }
          const previous = checkedTurns.at(-1)
          if (previous?.slot === turn.slot) previous.units.push(...kept)
          else checkedTurns.push({ ...turn, units: kept })
        }
        const host = input.lineUp.hosts.find(host => host.slot === 1)!
        if (checkedTurns[0].slot !== 1) checkedTurns.unshift({ slot: 1, voiceName: host.voiceName, units: [] })
        const welcome = { id: randomUUID(), kind: 'connective' as const, text: 'Welcome to Citadex.', citations: [], fixed: true }
        const signOff = { id: randomUUID(), kind: 'connective' as const, text: 'Thanks for listening.', citations: [], fixed: true }
        checkedTurns[0].units.unshift(welcome)
        checkedTurns.at(-1)!.units.push(signOff)
        return { json: { turns: checkedTurns, report: grounded.report } }
      },
    }, {
      name: 'voicing', step: 'Recording the voices',
      run: async ctx => {
        ctx.signal.throwIfAborted()
        const input = ctx.input as DeepDiveJobInput
        const { turns } = JSON.parse(await readFile(ctx.outputPaths[2], 'utf8')) as { turns: CheckedTurn[] }
        const voicedUnits = addFillers(turns, ctx.jobId)
        const hosts = [...input.lineUp.hosts].sort((a, b) => a.slot - b.slot)
        const voiced: VoicedTurn[] = new Array(turns.length)
        for (const [hostIndex, host] of hosts.entries()) {
          ctx.signal.throwIfAborted()
          const hostTurns = turns.map((turn, index) => ({ ...turn, index })).filter(turn => turn.slot === host.slot)
          if (hostTurns.length) {
            const workDir = join(ctx.workDirectory, `host-${host.slot}`)
            mkdirSync(workDir, { recursive: true })
            const turnChunks = hostTurns.map(turn => chunkTurn(turn.units.map((unit, unitIndex) => ({
              ...unit, text: voicedUnits[turn.index][unitIndex],
            }))))
            const texts = turnChunks.flat()
            const savedPath = join(workDir, 'completed.json')
            const saved = existsSync(savedPath)
              ? JSON.parse(readFileSync(savedPath, 'utf8')) as { texts: string[]; turns: VoicedTurn[] } : undefined
            const names = turnChunks.map((chunks, index) => `host-${host.slot}-turn-${index}-${createHash('sha256').update(JSON.stringify({ voiceId: host.voiceId, chunks })).digest('hex')}.wav`)
            const pending = turnChunks.map((chunks, index) => ({ chunks, index }))
              .filter(({ index }) => !existsSync(join(ctx.workDirectory, names[index])))
            let clips: Buffer[] | undefined
            const hostClips: VoicedTurn[] = []
            for (const [index, chunks] of turnChunks.entries()) {
              const clipFile = await ctx.piece(names[index], async () => {
                // Older Jobs saved a whole Host at once. Keep those completed turns too.
                const legacy = saved?.turns[index]
                if (JSON.stringify(saved?.texts) === JSON.stringify(texts) && legacy && existsSync(legacy.clipFile)) return readFileSync(legacy.clipFile)
                if (!clips) {
                  const pendingTexts = pending.flatMap(turn => turn.chunks)
                  clips = await ctx.runEngine({ engine: deps.audioEngine, execute: engine => {
                    ctx.signal.throwIfAborted()
                    return (deps.voiceHostTurns ?? voiceHostTurns)({
                      texts: pendingTexts, voiceRef: getVoiceReference(deps.voicesDirectory, host.voiceId), workDir, signal: ctx.signal,
                      run: (_command, args, signal) => engine.run(args, signal),
                    })
                  } })
                  ctx.signal.throwIfAborted()
                  if (clips.length !== pendingTexts.length) throw new Error('Host clip count does not match chunk count')
                }
                const chunkOffset = pending.filter(turn => turn.index < index).reduce((total, turn) => total + turn.chunks.length, 0)
                const decoded = clips.slice(chunkOffset, chunkOffset + chunks.length).map(clip => readMonoPcmWav(clip))
                const sampleRate = decoded[0].sampleRate
                if (decoded.some(clip => clip.sampleRate !== sampleRate)) throw new Error('Host turn chunks have different sample rates')
                const gap = Math.round(sampleRate * 0.15)
                const samples = new Int16Array(decoded.reduce((total, clip) => total + clip.samples.length, 0) + gap * (decoded.length - 1))
                let offset = 0
                for (const [chunkIndex, chunk] of decoded.entries()) {
                  samples.set(chunk.samples, offset)
                  offset += chunk.samples.length
                  if (chunkIndex < decoded.length - 1) offset += gap
                }
                return writeMonoPcmWav({ sampleRate, samples })
              })
              const decoded = readMonoPcmWav(readFileSync(clipFile))
              hostClips.push({ slot: host.slot, clipFile, duration: decoded.samples.length / decoded.sampleRate })
            }
            hostClips.forEach((clip, index) => { voiced[hostTurns[index].index] = clip })
          }
          ctx.reportProgress((hostIndex + 1) / hosts.length, 'Recording the voices')
        }
        ctx.signal.throwIfAborted()
        return { json: { turns: voiced } }
      },
    }, {
      name: 'assembly', step: 'Putting the episode together',
      run: async ctx => {
        ctx.signal.throwIfAborted()
        const { turns } = JSON.parse(await readFile(ctx.outputPaths[2], 'utf8')) as { turns: CheckedTurn[] }
        const voiced = JSON.parse(await readFile(ctx.outputPaths[3], 'utf8')) as { turns: VoicedTurn[] }
        const gaps = turnGaps(turns, ctx.jobId)
        const clips = []
        for (const turn of voiced.turns) {
          ctx.signal.throwIfAborted()
          clips.push(readMonoPcmWav(await readFile(turn.clipFile)))
        }
        ctx.signal.throwIfAborted()
        const sampleRate = clips[0].sampleRate
        if (clips.some(clip => clip.sampleRate !== sampleRate)) throw new Error('Host clips have different sample rates')
        const gapSamples = gaps.map(gap => Math.round(sampleRate * gap))
        const samples = new Int16Array(clips.reduce((total, clip) => total + clip.samples.length, 0) + gapSamples.reduce((total, gap) => total + gap, 0))
        const lines = []
        let offset = 0
        for (const [index, clip] of clips.entries()) {
          const turn = turns[index]
          const start = offset / sampleRate
          samples.set(clip.samples, offset)
          offset += clip.samples.length
          lines.push({ slot: turn.slot, voiceName: turn.voiceName, start, end: offset / sampleRate, units: turn.units })
          if (index < clips.length - 1) offset += gapSamples[index]
        }
        ctx.signal.throwIfAborted()
        const transcriptPath = `${ctx.workDirectory}.transcript.json`
        writeFileSync(`${transcriptPath}.tmp`, JSON.stringify({ lines }))
        renameSync(`${transcriptPath}.tmp`, transcriptPath)
        return { data: writeMonoPcmWav({ sampleRate, samples }), extension: 'wav' }
      },
    }, {
      name: 'save', step: 'Saving the podcast',
      run: async ctx => {
        ctx.signal.throwIfAborted()
        const input = ctx.input as DeepDiveJobInput
        const artifact = deps.artifacts.savePodcast({ jobId: ctx.jobId, notebookId: ctx.notebookId,
          sourceIds: input.sourceIds, lineUp: input.lineUp, audioPath: ctx.outputPaths[4],
          transcriptPath: ctx.outputPaths[4].replace(/\.wav$/, '.transcript.json'), groundingPath: ctx.outputPaths[2] })
        return { json: { artifactId: artifact.id } }
      },
    }],
  }
}
