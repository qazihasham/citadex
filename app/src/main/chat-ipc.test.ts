import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import type { Citadex } from '../shared/citadex'
import type { ChatProgress } from '../shared/chat'
import { createChat } from './chat'
import { openDatabase } from './database'
import { EngineScheduler } from './engine-scheduler'
import { registerChatHandlers } from './ipc'
import { createWorkspace } from './workspace'

test('Chat IPC validates arguments and the preload bridge carries messages and removable progress events', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-chat-ipc-'))
  const database = openDatabase(join(directory, 'chat.db'))
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const listeners = new Map<string, (event: unknown, progress: ChatProgress) => void>()
  try {
    const workspace = createWorkspace(database)
    const notebook = workspace.create('Research')
    const conversation = workspace.createChat(notebook.id)
    const chat = createChat(database, {
      workspace, scheduler: new EngineScheduler(), retrieve: async () => [],
      engine: { id: 'unused', device: 'gpu', isRunning: () => true, start: async () => {}, stop: async () => {}, chat: async () => { throw new Error('Unexpected LLM') } },
      onProgress: event => listeners.get('chat:progress')?.({}, event),
    })
    registerChatHandlers({ handle: (channel, handler) => { handlers.set(channel, handler) } }, chat)
    expect([...handlers.keys()].sort()).toEqual(['chat:ask', 'chat:messages'])
    for (const id of [null, undefined, 1, {}, [], '', '  ']) {
      expect(() => handlers.get('chat:ask')!({}, id, 'Question')).toThrow(TypeError)
      expect(() => handlers.get('chat:messages')!({}, id)).toThrow(TypeError)
    }
    for (const question of [null, undefined, 1, {}, [], '', '  ']) expect(() => handlers.get('chat:ask')!({}, conversation.id, question)).toThrow(TypeError)
    expect(chat.messages(conversation.id)).toEqual([])
    let bridge!: Citadex
    vi.doMock('electron', () => ({
      contextBridge: { exposeInMainWorld: (_name: string, value: Citadex) => { bridge = value } },
      ipcRenderer: {
        invoke: (channel: string, ...args: unknown[]) => Promise.resolve(handlers.get(channel)!({}, ...args)),
        on: (channel: string, listener: (event: unknown, progress: ChatProgress) => void) => { listeners.set(channel, listener) },
        removeListener: (channel: string) => { listeners.delete(channel) },
      },
      webUtils: {},
    }))
    await import('../preload/index')
    const progress: ChatProgress[] = []
    const unsubscribe = bridge.chat.onProgress(event => progress.push(event))
    const answer = await bridge.chat.ask(conversation.id, 'What can we discuss?')
    expect(await bridge.chat.messages(conversation.id)).toMatchObject([{ role: 'user', text: 'What can we discuss?' }, answer])
    expect(progress).toEqual([{ chatId: conversation.id, type: 'finding' }, { chatId: conversation.id, type: 'done' }])
    unsubscribe()
    expect(listeners.has('chat:progress')).toBe(false)
  } finally {
    vi.doUnmock('electron')
    database.close()
    rmSync(directory, { recursive: true })
  }
})
