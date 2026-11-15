import type { AppDatabase } from './database'
import type { Workspace } from '../shared/citadex'
import type { ChatCitation, ChatMessage, ChatPipeline, ChatProgress, ChatUnit } from '../shared/chat'
import type { Engine, EngineEvent, EngineScheduler } from './engine-scheduler'
import type { LlamaServer } from './llama-server'
import type { Retriever } from './retrieval'
import { groundUnits, type VerificationReport } from './grounding'
import { createGroundingLlm } from './grounding-eval'
import { findQuote } from '../shared/quote-matching'
import { prepareFigurePassages } from './figure-passages'
import type { Enrichment } from './enrichment'

const writerSchema = {
  type: 'object', additionalProperties: false, required: ['units'], properties: {
    units: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'text', 'citations'], properties: {
      kind: { type: 'string', enum: ['factual', 'connective'] }, text: { type: 'string' },
      citations: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['passageId', 'quote'], properties: {
        passageId: { type: 'string' }, quote: { type: 'string' },
      } } },
    } } },
  },
}

interface WriterUnit { kind: ChatUnit['kind']; text: string; citations: { passageId: string; quote: string }[] }
function parseDraft(value: unknown): WriterUnit[] {
  if (!value || typeof value !== 'object' || !('units' in value) || !Array.isArray(value.units)) throw new Error('Writer returned invalid Units')
  for (const unit of value.units) {
    if (!unit || !['factual', 'connective'].includes(unit.kind) || typeof unit.text !== 'string' || !Array.isArray(unit.citations)
      || unit.citations.some((citation: unknown) => !citation || typeof citation !== 'object'
        || !('passageId' in citation) || typeof citation.passageId !== 'string' || !('quote' in citation) || typeof citation.quote !== 'string')) {
      throw new Error('Writer returned invalid Units')
    }
  }
  return value.units as WriterUnit[]
}

interface ChatOptions {
  workspace: Workspace
  scheduler: EngineScheduler
  engine: Engine & Pick<LlamaServer, 'chat'>
  retrieve: Retriever['retrieve']
  enrichment?: Pick<Enrichment, 'yieldToForeground'>
  log?(line: string): void
  onProgress?(event: ChatProgress): void
}

export function createChat(database: AppDatabase, options: ChatOptions): ChatPipeline {
  function getChat(chatId: string): { notebookId: string } {
    const row = database.get(`SELECT c.notebook_id FROM chats c JOIN notebooks n ON n.id = c.notebook_id
      WHERE c.id = ? AND c.deleted_at IS NULL AND n.deleted_at IS NULL`, chatId)
    if (!row) throw new Error('Chat not found')
    return { notebookId: row.notebook_id as string }
  }

  function messages(chatId: string): ChatMessage[] {
    getChat(chatId)
    return database.all('SELECT * FROM chat_messages WHERE chat_id = ? ORDER BY rowid', chatId).map(row => ({
      id: row.id as string, chatId, role: row.role as ChatMessage['role'], text: row.text as string, created: row.created as string,
      report: row.report === null ? null : JSON.parse(row.report as string) as VerificationReport,
      cutUnits: JSON.parse(row.cut_units as string) as ChatUnit[],
      units: database.all('SELECT * FROM answer_units WHERE message_id = ? ORDER BY sort_order', row.id as string).map(unit => ({
        id: unit.id as string, kind: unit.kind as ChatUnit['kind'], text: unit.text as string,
        citations: database.all('SELECT * FROM answer_citations WHERE unit_id = ? ORDER BY sort_order', unit.id as string).map(citation => ({
          ...(citation.your_note === 1 ? { yourNote: true } : {}),
          ...(citation.figure_id != null ? { figureId: citation.figure_id as string } : {}),
          sourceId: citation.source_id as string, sourceTitle: citation.source_title as string,
          location: { type: citation.location_type as ChatCitation['location']['type'], number: citation.location_number as number },
          passage: { page: citation.location_number as number, text: citation.passage_text as string }, quote: citation.quote as string,
        })),
      })),
    }))
  }

  return {
    messages,
    async ask(chatId, question) {
      const began = Date.now()
      const trace = (event: string) => options.log?.(JSON.stringify({ timestamp: new Date().toISOString(), component: 'chat', chatId, event, elapsedMs: Date.now() - began }))
      try {
        const { notebookId } = getChat(chatId)
        const groundingEnabled = database.get("SELECT value FROM settings WHERE key = 'grounding.enabled'")?.value === '1'
        const text = question.trim()
        if (!text) throw new Error('Enter a question')
        trace('asked')
        await options.enrichment?.yieldToForeground()
        trace('foreground-ready')
        options.onProgress?.({ chatId, type: 'finding' })
        const sourceIds = database.all(`SELECT s.id FROM chat_sources cs JOIN sources s ON s.id = cs.source_id
          JOIN notebook_sources ns ON ns.source_id = s.id AND ns.notebook_id = ?
          WHERE cs.chat_id = ? AND s.state = 'ready' ORDER BY s.id`, notebookId, chatId).map(row => row.id as string)
        let units: ChatUnit[] = [{ id: crypto.randomUUID(), kind: 'connective', text: 'No Sources are selected.', citations: [] }]
        let cutUnits: ChatUnit[] = []
        let report: VerificationReport = { checked: groundingEnabled, units: [], cuts: [], passedAfterRepair: [] }
        const onEngineEvent = (event: EngineEvent) => {
          if (event.type === 'waiting') options.onProgress?.({ chatId, type: 'waiting', message: 'Waiting for the podcast to finish its current step' })
        }
        if (sourceIds.length) {
          trace('retrieval-started')
          const { passages, hints } = prepareFigurePassages(database, await options.retrieve({ notebookId, sourceIds, query: text, limit: 10 }))
          trace('retrieval-completed')
          await options.scheduler.run({
            engine: options.engine, label: 'Chat answer', onEvent: onEngineEvent,
            execute: async engine => {
              options.onProgress?.({ chatId, type: 'writing' })
              const response = await engine.chat({
                messages: [{ role: 'user', content: `Answer the question using only these passages. Return concise Units, each a complete sentence. Every factual Unit must cite one or more passage ids and an exact, contiguous quote copied from each passage. Each cited quote must contain every proper name and number used by that Unit. Do not add facts unsupported by the quotes, and do not restate a claim in another Unit. Connective Units carry no facts and no citations. If the passages do not answer the question, return no Units.\n\nQuestion:\n${text}\n\nPassages:\n${passages.map((passage, index) => `[p${index + 1}] ${passage.text}`).join('\n\n')}${hints}` }],
                temperature: 0, max_tokens: 3072,
                response_format: { type: 'json_schema', json_schema: { name: 'cited_answer', strict: true, schema: writerSchema } },
              })
              if (response.finishReason === 'length') throw new Error('Writer response was truncated')
              const draft: ChatUnit[] = parseDraft(response.json).map(unit => ({
                id: crypto.randomUUID(), kind: unit.kind, text: unit.text,
                citations: unit.citations.flatMap(citation => {
                  const index = passages.findIndex((_passage, index) => citation.passageId === `p${index + 1}`)
                  const passage = passages[index]
                  if (!passage) return []
                  const match = findQuote(passage.text, citation.quote)
                  if (!match) return []
                  const source = database.get('SELECT title, note_id FROM sources WHERE id = ?', passage.sourceId)
                  return [{ sourceId: passage.sourceId, sourceTitle: source?.title as string, ...(source?.note_id != null ? { yourNote: true } : {}),
                    ...(passage.figureId ? { figureId: passage.figureId } : {}),
                    location: passage.location, passage: { page: passage.location.number, text: passage.text }, quote: passage.text.slice(match.start, match.end) }]
                }),
              }))
              options.onProgress?.({ chatId, type: 'checking', count: draft.length })
              // This entire stage already owns the scheduler's GPU lane. Re-entering it would deadlock.
              const withinStage: Pick<EngineScheduler, 'run'> = { run: work => work.execute(work.engine, () => {}) }
              const grounded = await groundUnits(draft, createGroundingLlm(withinStage, engine, 'claims'), { enabled: groundingEnabled, repair: true, knownNames: [] })
              units = grounded.units.some(unit => unit.kind === 'factual')
                ? grounded.units as ChatUnit[]
                : [{ id: crypto.randomUUID(), kind: 'connective', text: "I couldn't find support for an answer in your selected Sources.", citations: [] }]
              report = grounded.report
              cutUnits = draft.filter(unit => report.cuts.includes(unit.id))
            },
          })
        }
        const answerId = crypto.randomUUID()
        const created = new Date().toISOString()
        database.transaction(() => {
          options.workspace.setFirstQuestion(chatId, text)
          database.run('INSERT INTO chat_messages (id, chat_id, role, text, created) VALUES (?, ?, ?, ?, ?)', crypto.randomUUID(), chatId, 'user', text, created)
          database.run('INSERT INTO chat_messages (id, chat_id, role, text, created, report, cut_units) VALUES (?, ?, ?, ?, ?, ?, ?)', answerId, chatId, 'assistant', units.map(unit => unit.text.trim()).join(' '), created, JSON.stringify(report), JSON.stringify(cutUnits))
          units.forEach((unit, order) => {
            database.run('INSERT INTO answer_units (id, message_id, sort_order, kind, text) VALUES (?, ?, ?, ?, ?)', unit.id, answerId, order, unit.kind, unit.text)
            unit.citations.forEach((citation, order) => database.run(`INSERT INTO answer_citations
              (unit_id, sort_order, source_id, source_title, location_type, location_number, passage_text, quote, your_note, figure_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            unit.id, order, citation.sourceId, citation.sourceTitle, citation.location.type, citation.location.number, citation.passage.text, citation.quote, citation.yourNote ? 1 : 0, citation.figureId ?? null))
          })
          database.run('UPDATE chats SET last_activity = ? WHERE id = ?', created, chatId)
          options.workspace.recordActivity(notebookId)
        })
        options.onProgress?.({ chatId, type: 'done' })
        trace('done')
        return messages(chatId).find(message => message.id === answerId)!
      } catch (error) {
        trace('failed')
        options.onProgress?.({ chatId, type: 'failed', message: error instanceof Error ? error.message : String(error) })
        throw error
      }
    },
  }
}
