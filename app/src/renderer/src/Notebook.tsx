import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { Chat, Notebook } from '../../shared/citadex'
import { Button, ChatMessage, Composer, Dialog, EmptyState, IconButton, List, ListRow, Menu, Panel, PanelSection, ResizableSplit, TextField } from './components'

function usePanelLayout() {
  const [queries] = useState(() => {
    const styles = getComputedStyle(document.documentElement)
    return ['--breakpoint-panel-stack', '--breakpoint-panel-expanded'].map(token => {
      const breakpoint = styles.getPropertyValue(token).trim()
      return breakpoint && typeof window.matchMedia === 'function' ? window.matchMedia(`(width < ${breakpoint})`) : undefined
    })
  })
  const subscribe = useCallback((onChange: () => void) => {
    queries.forEach(query => query?.addEventListener('change', onChange))
    return () => { queries.forEach(query => query?.removeEventListener('change', onChange)) }
  }, [queries])
  return useSyncExternalStore(subscribe, () => queries[0]?.matches ? 'stacked' : queries[1]?.matches ? 'narrow' : 'expanded')
}

export function NotebookScreen({ notebook: initialNotebook, onBack, onRename, onDelete }: { notebook: Notebook; onBack: () => void; onRename: (notebook: Notebook) => void; onDelete: () => void }) {
  const [notebook, setNotebook] = useState(initialNotebook)
  const [chats, setChats] = useState<Chat[]>([])
  const [chat, setChat] = useState<Chat>()
  const [question, setQuestion] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(initialNotebook.title)
  const [chatTitle, setChatTitle] = useState('')
  const [chatToRename, setChatToRename] = useState<Chat>()
  const [chatToDelete, setChatToDelete] = useState<Chat>()
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const panelLayout = usePanelLayout()
  const studioStorageKey = `notebook.${notebook.id}.studio-panel`
  const [studioChoice, setStudioChoice] = useState<boolean | undefined>(() => {
    try {
      const stored = localStorage.getItem(studioStorageKey)
      return stored === 'collapsed' ? true : stored === 'expanded' ? false : undefined
    } catch { return undefined }
  })
  const studioCollapsed = panelLayout !== 'stacked' && (studioChoice ?? panelLayout === 'narrow')

  function chooseStudioCollapsed(collapsed: boolean) {
    setStudioChoice(collapsed)
    try { localStorage.setItem(studioStorageKey, collapsed ? 'collapsed' : 'expanded') } catch { /* Keep the current choice if storage is unavailable. */ }
  }

  useEffect(() => {
    let active = true
    void window.citadex.workspace.listChats(notebook.id).then(async (items) => {
      if (!active) return
      if (items.length) {
        setChats(items)
        setChat(items[0])
        void window.citadex.workspace.chatSourceSelection(items[0].id)
      } else {
        const created = await window.citadex.workspace.createChat(notebook.id)
        if (active) { setChats([created]); setChat(created) }
      }
    })
    return () => { active = false }
  }, [notebook.id])

  async function saveNotebookTitle() {
    if (!title.trim()) { setError('Enter a Notebook title'); return }
    setError(undefined)
    setSaving(true)
    try {
      const updated = await window.citadex.workspace.rename(notebook.id, { title })
      setNotebook(updated)
      onRename(updated)
      setRenaming(false)
    } catch { setError('Could not rename the Notebook. Try again.') }
    finally { setSaving(false) }
  }

  async function createChat() {
    const created = await window.citadex.workspace.createChat(notebook.id)
    setChats(items => [created, ...items])
    setChat(created)
    setQuestion('')
    void window.citadex.workspace.chatSourceSelection(created.id)
  }

  async function saveChatTitle() {
    if (!chatToRename || !chatTitle.trim()) { setError('Enter a Chat title'); return }
    setSaving(true)
    try {
      const updated = await window.citadex.workspace.renameChat(chatToRename.id, { title: chatTitle })
      setChats(items => items.map(item => item.id === updated.id ? updated : item))
      if (chat?.id === updated.id) setChat(updated)
      setChatToRename(undefined)
      setError(undefined)
    } catch { setError('Could not rename the Chat. Try again.') }
    finally { setSaving(false) }
  }

  async function deleteChat(target: Chat) {
    await window.citadex.workspace.deleteChat(target.id)
    const remaining = chats.filter(item => item.id !== target.id)
    if (remaining.length) {
      setChats(remaining)
      if (chat?.id === target.id) { setChat(remaining[0]); setQuestion('') }
    } else {
      const next = await window.citadex.workspace.createChat(notebook.id)
      setChats([next])
      setChat(next)
      setQuestion('')
    }
    setChatToDelete(undefined)
  }

  async function sendQuestion(text: string) {
    if (!chat) return
    const updated = await window.citadex.workspace.setFirstQuestion(chat.id, text)
    setChats(items => items.map(item => item.id === updated.id ? updated : item))
    setChat(updated)
    setQuestion(text)
  }

  return <div className="flex min-h-screen min-w-0 flex-col min-panel-stack:h-screen min-panel-stack:min-h-0 min-panel-stack:overflow-hidden">
    <header className="app-bar shrink-0">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <IconButton icon="arrow-left" label="Back to Home" onClick={onBack} />
        <h1 className="cx-text-page-title m-0 min-w-0 flex-1 truncate">{notebook.title}</h1>
      </div>
      <div className="app-bar-end">
        <Menu label={`Options for ${notebook.title}`} triggerIcon="more" triggerLabel={`Options for ${notebook.title}`} align="end" items={[
          { label: 'Rename', onSelect: () => { setTitle(notebook.title); setError(undefined); setRenaming(true) } },
          { type: 'separator' },
          { label: 'Delete', danger: true, onSelect: () => setConfirmDelete(true) },
        ]} />
      </div>
    </header>
    <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 min-panel-stack:flex-row min-panel-stack:overflow-hidden min-panel-stack:p-6" aria-label={notebook.title}>
      <section className="order-1 flex min-h-72 min-w-0 flex-col gap-4 overflow-hidden rounded-2xl border border-line bg-bg p-4 min-panel-stack:order-2 min-panel-stack:min-h-0 min-panel-stack:basis-(--panel-min) min-panel-stack:grow" aria-label="Chat">
        <div className="mx-auto flex w-full max-w-measure shrink-0 items-center gap-2">
          <h2 className="m-0 min-w-0 flex-1 truncate text-base font-semibold text-ink">{chat?.title ?? 'Chat'}</h2>
        </div>
        <div role="log" aria-label="Chat messages" className="min-h-0 flex-1 overflow-y-auto">
          <div className={`mx-auto flex min-h-full w-full max-w-measure flex-col gap-4 ${question ? '' : 'justify-center'}`}>
            {question ? <ChatMessage role="question" text={question} /> : <EmptyState icon="book" title="Start a Chat" action={<Button disabled variant="tonal">Add sources</Button>}>Add sources, then ask a question about them.</EmptyState>}
          </div>
        </div>
        <div role="group" aria-label="Chat composer" className="mx-auto w-full max-w-measure shrink-0">
          <Composer placeholder="Ask a question about your Sources" meta="0 sources" onSend={(text) => { void sendQuestion(text) }} onSettings={false} />
        </div>
      </section>
      <div className="order-2 flex min-h-0 min-w-0 flex-col min-panel-stack:order-1 min-panel-stack:basis-(--panel-w) min-panel-stack:min-w-(--panel-min)"><Panel title="Sources" side="left" width="100%" actions={<Button disabled size="sm">Add sources</Button>}>
        <ResizableSplit storageKey={`notebook.${notebook.id}.sources-chats`} top={<PanelSection label="Notebook Sources"><p className="m-0 text-meta text-ink-muted">No Sources yet.</p></PanelSection>} bottom={<PanelSection title="Chats" action={<Button size="sm" onClick={() => void createChat()}>New chat</Button>}>
          <List aria-label="Chats">{chats.map(item => <ListRow key={item.id} title={item.title} onOpen={() => { setChat(item); setQuestion(''); void window.citadex.workspace.chatSourceSelection(item.id) }} trailing={<Menu label={`Options for ${item.title}`} triggerIcon="more" triggerLabel={`Options for ${item.title}`} align="end" items={[{ label: 'Rename', onSelect: () => { setChatTitle(item.title); setChatToRename(item); setError(undefined) } }, { type: 'separator' }, { label: 'Delete', danger: true, onSelect: () => setChatToDelete(item) }]} />} />)}</List>
        </PanelSection>} />
      </Panel></div>
      <div className={`order-3 flex min-h-0 min-w-0 flex-col ${studioCollapsed ? 'min-panel-stack:w-(--panel-rail) min-panel-stack:flex-none' : 'min-panel-stack:basis-(--panel-w) min-panel-stack:min-w-(--panel-min)'}`}><Panel title="Studio" side="right" width="100%" collapsed={studioCollapsed} onExpand={() => chooseStudioCollapsed(false)} onCollapse={panelLayout === 'stacked' ? undefined : () => chooseStudioCollapsed(true)}>
        <PanelSection label="Studio tools"><p className="m-0 text-meta text-ink-muted">Studio tools arrive soon.</p></PanelSection>
      </Panel></div>
    </main>
    {renaming && <Dialog open title="Rename Notebook" onClose={saving ? undefined : () => setRenaming(false)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setRenaming(false)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveNotebookTitle()}>Save notebook</Button>
    </>}>
      <TextField label="Title" disabled={saving} error={error} value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
    </Dialog>}
    {chatToRename && <Dialog open title="Rename Chat" onClose={saving ? undefined : () => setChatToRename(undefined)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setChatToRename(undefined)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveChatTitle()}>Save chat</Button>
    </>}><TextField label="Title" disabled={saving} error={error} value={chatTitle} onChange={event => setChatTitle(event.currentTarget.value)} /></Dialog>}
    {chatToDelete && <Dialog open title="Move Chat to Trash" onClose={() => setChatToDelete(undefined)} footer={<><Button variant="ghost" onClick={() => setChatToDelete(undefined)}>Cancel</Button><Button variant="danger" onClick={() => void deleteChat(chatToDelete)}>Move to Trash</Button></>}><p className="m-0 text-body">This Chat will stay in Trash for 30 days.</p></Dialog>}
    {confirmDelete && <Dialog open title="Move Notebook to Trash" onClose={() => setConfirmDelete(false)} footer={<><Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button><Button variant="danger" onClick={() => { void window.citadex.workspace.deleteNotebook(notebook.id).then(onDelete) }}>Move to Trash</Button></>}><p className="m-0 text-body">This Notebook will stay in Trash for 30 days.</p></Dialog>}
  </div>
}
