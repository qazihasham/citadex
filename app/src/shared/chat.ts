import type { Citation, Unit, VerificationReport } from '../main/grounding'

export interface ChatCitation extends Citation {
  sourceTitle: string
  location: { type: 'page' | 'slide' | 'sheet' | 'document'; number: number }
}

export interface ChatUnit extends Unit {
  citations: ChatCitation[]
}

export interface ChatMessage {
  id: string
  chatId: string
  role: 'user' | 'assistant'
  text: string
  created: string
  units: ChatUnit[]
  cutUnits: ChatUnit[]
  report: VerificationReport | null
}

export type ChatProgress = { chatId: string } & (
  | { type: 'finding' | 'writing' | 'done' }
  | { type: 'checking'; count: number }
  | { type: 'waiting' | 'failed'; message: string }
)

export interface ChatPipeline {
  ask(chatId: string, question: string): Promise<ChatMessage>
  messages(chatId: string): ChatMessage[]
}

export const chatChannels = { ask: 'chat:ask', messages: 'chat:messages', progress: 'chat:progress' } as const
