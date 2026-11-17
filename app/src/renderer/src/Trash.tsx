import { useEffect, useState } from 'react'
import type { TrashItem } from '../../shared/citadex'
import { Button, Dialog, EmptyState, IconButton, List, ListRow, Menu, QueueButton, ToastProvider, useToast } from './components'

function dateLabel(value: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(value))
}

function expiryLabel(item: TrashItem): string {
  const days = Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - Date.now()) / 86_400_000))
  return `Deleted ${dateLabel(item.deletedAt)} · Deleted forever in ${days} days`
}

function TrashView({ onBack }: { onBack: () => void }) {
  const { showToast } = useToast()
  const [items, setItems] = useState<TrashItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [target, setTarget] = useState<TrashItem | null>(null)
  const [emptying, setEmptying] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    let active = true
    void window.citadex.workspace.trash().then(value => { if (active) { setItems(value); setError(undefined) } })
      .catch(() => { if (active) setError('Could not load Trash. Try again.') })
      .finally(() => { if (active) setLoaded(true) })
    return () => { active = false }
  }, [])

  async function restore(item: TrashItem) {
    try {
      const restored = await window.citadex.workspace.restoreTrashItem(item.id)
      setItems(current => current.filter(value => value.id !== item.id && value.id !== item.parentNotebookId))
      if (item.kind === 'Source' && restored === null) showToast({ message: "Restored to your Library. It isn't in any Notebook now." })
    } catch { setError(`Could not restore the ${item.kind}. Try again.`) }
  }
  async function deleteForever() {
    if (!target) return
    try { await window.citadex.workspace.deleteForever(target.id); setItems(current => current.filter(value => value.id !== target.id)); setTarget(null) }
    catch { setError(`Could not delete the ${target.kind} forever. Try again.`) }
  }
  async function emptyTrash() {
    try { await window.citadex.workspace.emptyTrash(); setItems([]); setEmptying(false) }
    catch { setError('Could not empty Trash. Try again.') }
  }

  return <>
    <header className="app-bar">
      <div className="app-bar-brand flex min-w-0 items-center gap-2">
        <IconButton icon="arrow-left" label="Back to Home" onClick={onBack} />
        <h1 className="cx-text-page-title m-0 min-w-0 flex-1 truncate">Trash</h1>
      </div>
      <div className="app-bar-end"><QueueButton />{items.length > 0 && <Button variant="tonal" onClick={() => setEmptying(true)}>Empty Trash</Button>}</div>
    </header>
    <main className="mx-auto flex w-full max-w-content-max flex-col gap-6 px-6 py-8 max-compact:px-4" data-area="trash">
      {error && <p role="alert" className="m-0 text-meta text-danger">{error}</p>}
      {!loaded && <p className="m-0 text-meta text-ink-muted">Loading Trash</p>}
      {loaded && items.length === 0 && <EmptyState icon="trash" title="Trash is empty" action={<span />}>
        Deleted items stay here for 30 days before they are deleted forever.
      </EmptyState>}
      {items.length > 0 && <List>{items.map(item => <ListRow key={item.id} title={item.title} meta={`${item.kind === 'Source' ? 'Source · ' : ''}${expiryLabel(item)}`} metaLines={2} trailing={<>
        <Button size="sm" variant="ghost" onClick={() => void restore(item)}>Restore</Button>
        <Menu label={`More options for ${item.title}`} triggerIcon="more" triggerContext={item.title} align="end" items={[{ label: 'Delete forever', danger: true, onSelect: () => setTarget(item) }]} />
      </>} />)}</List>}
    </main>
    {target && <Dialog size="sm" open alert title={`Delete ${target.kind} forever`} onClose={() => setTarget(null)} footer={<><Button variant="ghost" onClick={() => setTarget(null)}>Cancel</Button><Button variant="danger" onClick={() => void deleteForever()}>Delete forever</Button></>}><p className="m-0 text-body">This {target.kind} will be permanently deleted.</p></Dialog>}
    {emptying && <Dialog size="sm" open alert title="Empty Trash" onClose={() => setEmptying(false)} footer={<><Button variant="ghost" onClick={() => setEmptying(false)}>Cancel</Button><Button variant="danger" onClick={() => void emptyTrash()}>Empty Trash</Button></>}><p className="m-0 text-body">All items in Trash will be permanently deleted.</p></Dialog>}
  </>
}

export function Trash(props: { onBack: () => void }) {
  return <ToastProvider><TrashView {...props} /></ToastProvider>
}
