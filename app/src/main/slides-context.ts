import type { LlamaChatRequest, LlamaServer } from './llama-server'

/** Count the complete request again after every deterministic reduction, including retries. */
export async function fitSlidesRequest(
  engine: Pick<LlamaServer, 'countChatTokens'>, signal: AbortSignal,
  build: () => LlamaChatRequest, trim: () => string | undefined,
): Promise<LlamaChatRequest | undefined> {
  const changes: string[] = []
  for (;;) {
    signal.throwIfAborted()
    const request = build()
    const tokens = await engine.countChatTokens(request)
    signal.throwIfAborted()
    const reserved = request.max_tokens ?? 0
    if (tokens + reserved <= 8192) {
      if (changes.length) console.info(`[Slides context] ${request.response_format?.json_schema.name}: trimmed ${changes.join('; ')}; ${tokens} prompt + ${reserved} response tokens`)
      return request
    }
    const change = trim()
    if (!change) {
      console.info(`[Slides context] ${request.response_format?.json_schema.name}: trimmed ${changes.join('; ') || 'nothing'}; minimum request does not fit, using fallback`)
      return undefined
    }
    changes.push(change)
  }
}

const stopWords = new Set('a an the and or of in on at to for from by with as is are was were be been being has have had it this that these those its their figure fig shows showing'.split(' '))
function contentWords(text: string): Set<string> {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(word => word.length > 2 && !stopWords.has(word)))
}

export function figureRelevance(caption: string, claims: string[]): number {
  const words = contentWords(claims.join(' '))
  return [...contentWords(caption)].filter(word => words.has(word)).length
}

/** Keep evidence items whole; never truncate a quote or change the text being checked. */
export async function fitSlidesJsonEvidence(
  engine: Pick<LlamaServer, 'countChatTokens'>, signal: AbortSignal,
  request: LlamaChatRequest, label: string, evidence: readonly unknown[],
): Promise<LlamaChatRequest | undefined> {
  const remaining = [...evidence]
  const original = `${label}${JSON.stringify(evidence)}`
  return fitSlidesRequest(engine, signal, () => ({ ...request, messages: request.messages.map(message => ({ ...message,
    content: typeof message.content === 'string' ? message.content.replace(original, `${label}${JSON.stringify(remaining)}`) : message.content,
  })) }), () => {
    if (remaining.length <= 1) return undefined
    const index = remaining.length
    remaining.pop()
    return `${label.trim()} evidence item ${index} (reverse order)`
  })
}

/** Grounding and the ledger number whole evidence blocks; retained ids never change. */
export async function fitSlidesSourceRequest(
  engine: Pick<LlamaServer, 'countChatTokens'>, signal: AbortSignal, request: LlamaChatRequest,
): Promise<LlamaChatRequest | undefined> {
  const messages = request.messages.map(message => ({ ...message }))
  return fitSlidesRequest(engine, signal, () => ({ ...request, messages }), () => {
    for (let index = messages.length - 1; index >= 0; index--) {
      const content = messages[index].content
      if (typeof content !== 'string') continue
      // Narration keeps one offered claim, dropping extras in reverse ledger order,
      // then oldest continuity sentences, then the final claim for connective-only
      // narration. Slide fields and Targets are never trimmed.
      if (request.response_format?.json_schema.name === 'video_narration') {
        for (const { label, minimum, oldest, description } of [
          { label: '\n\nClaims:\n', minimum: 1, oldest: false, description: 'offered claim (reverse ledger order)' },
          { label: '\n\nPrevious sentences (continuity only): ', minimum: 0, oldest: true, description: 'previous sentence (oldest first)' },
          { label: '\n\nClaims:\n', minimum: 0, oldest: false, description: 'final offered claim (connective narration only)' },
        ]) {
          const offset = content.lastIndexOf(label)
          if (offset < 0) continue
          const start = offset + label.length
          const end = content.indexOf('\n\n', start)
          const boundary = end < 0 ? content.length : end
          const items = JSON.parse(content.slice(start, boundary)) as unknown[]
          if (items.length <= minimum) continue
          if (oldest) items.shift()
          else items.pop()
          messages[index] = { ...messages[index], content: content.slice(0, start) + JSON.stringify(items) + content.slice(boundary) }
          return description
        }
      }
      const hints = content.indexOf('\n\nFigure hints (do not cite):')
      if (hints >= 0) { messages[index] = { ...messages[index], content: content.slice(0, hints) }; return 'Figure description discovery hints' }
      const label = content.includes('\n\nPassages:\n') ? '\n\nPassages:\n' : '\n\nQuotes:\n'
      const offset = content.indexOf(label)
      if (offset < 0) continue
      const prefix = content.slice(0, offset + label.length)
      const blocks = content.slice(offset + label.length).split(/\n+(?=\[(?:p)?\d+\] )/)
      if (blocks.length > 1) {
        const removed = blocks.pop()!.match(/^\[([^\]]+)\]/)?.[1]
        messages[index] = { ...messages[index], content: prefix + blocks.join('\n\n') }
        return `Source evidence ${removed} (reverse order)`
      }
    }
    return undefined
  })
}
