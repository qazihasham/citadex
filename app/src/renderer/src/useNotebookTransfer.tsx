import { useEffect, useId, useRef, useState } from 'react'
import type { Notebook } from '../../shared/citadex'
import { Button, Checkbox, Dialog, EmptyState, List, ListRow, SearchField, useToast } from './components'

type TransferAction = { action: 'copy' } | { action: 'move'; fromNotebookId: string }
type Transfer = { sourceId: string; sourceIds?: string[]; notebooks: Notebook[]; existing: string[] } & TransferAction

export function useNotebookTransfer(onError: (message: string) => void, onSaved?: (action: 'copy' | 'move', sourceId: string) => void | Promise<void>, onManySaved?: () => void) {
  const [target, setTarget] = useState<Transfer>()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [addFirst, setAddFirst] = useState(false)
  const [moveDestination, setMoveDestination] = useState<Notebook>()
  const cancelButton = useRef<HTMLButtonElement>(null)
  const afterMenuClose = useRef<(() => void) | undefined>(undefined)
  const reasonId = useId()
  const { showToast } = useToast()

  useEffect(() => { if (addFirst) cancelButton.current?.focus() }, [addFirst])

  async function open(sourceId: string, action: TransferAction, trigger?: HTMLButtonElement) {
    const menuClosed = new Promise<void>(resolve => {
      afterMenuClose.current = () => { trigger?.focus(); resolve() }
    })
    try {
      const [notebooks, usage] = await Promise.all([window.citadex.workspace.list(), action.action === 'copy' ? window.citadex.library.sourceUsage(sourceId) : Promise.resolve({ notebooks: [] }), menuClosed])
      setQuery('')
      setSelected([])
      setError(undefined)
      setAddFirst(false)
      setMoveDestination(undefined)
      setTarget({ sourceId, notebooks, existing: usage.notebooks.map(item => item.id), ...action })
    } catch { onError('Could not load Notebooks. Try again.') }
  }

  async function copy(addToLibrary = false) {
    if (!target || target.action !== 'copy' || saving || !selected.length) return
    setSaving(true)
    setError(undefined)
    try {
      if (target.sourceIds) {
        await window.citadex.library.copyManyToNotebooks(target.sourceIds, selected)
        setTarget(undefined)
        showToast({ message: `Copied ${target.sourceIds.length} ${target.sourceIds.length === 1 ? 'Source' : 'Sources'} to ${selected.length} ${selected.length === 1 ? 'Notebook' : 'Notebooks'}` })
        onManySaved?.()
        return
      }
      let added: string[]
      if (addToLibrary) {
        const result = await window.citadex.library.addToLibraryAndCopy(target.sourceId, selected)
        added = result.added
      } else {
        const result = await window.citadex.library.copyToNotebooks(target.sourceId, selected)
        if (!result.ok) { setAddFirst(true); return }
        added = result.added
      }
      setTarget(undefined)
      showToast({ message: `Copied to ${added.length} ${added.length === 1 ? 'Notebook' : 'Notebooks'}` })
      await onSaved?.('copy', target.sourceId)
    } catch { setError('Could not copy the Source. Try again.') }
    finally { setSaving(false) }
  }

  async function move(destination: Notebook, addToLibrary = false) {
    if (!target || target.action !== 'move' || saving) return
    setSaving(true)
    setError(undefined)
    try {
      if (addToLibrary) {
        await window.citadex.library.addToLibraryAndMove(target.sourceId, target.fromNotebookId, destination.id)
      } else {
        const result = await window.citadex.library.moveToNotebook(target.sourceId, target.fromNotebookId, destination.id)
        if (!result.ok) { setMoveDestination(destination); setAddFirst(true); return }
      }
      setTarget(undefined)
      showToast({ message: `Moved to ${destination.title}` })
      await onSaved?.('move', target.sourceId)
    } catch { setError('Could not move the Source. Try again.') }
    finally { setSaving(false) }
  }

  function close() { if (!saving) setTarget(undefined) }
  const visible = target?.notebooks.filter(item => (target.action !== 'move' || item.id !== target.fromNotebookId) && item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) ?? []

  return {
    openCopyMany: async (sourceIds: string[]) => {
      try {
        const notebooks = await window.citadex.workspace.list()
        setQuery('')
        setSelected([])
        setError(undefined)
        setAddFirst(false)
        setTarget({ sourceId: sourceIds[0], sourceIds, notebooks, existing: [], action: 'copy' })
      } catch { onError('Could not load Notebooks. Try again.') }
    },
    openCopy: (sourceId: string, trigger?: HTMLButtonElement) => open(sourceId, { action: 'copy' }, trigger),
    openMove: (sourceId: string, fromNotebookId: string, trigger?: HTMLButtonElement) => open(sourceId, { action: 'move', fromNotebookId }, trigger),
    onMenuCloseAutoFocus: (event: Event) => {
      if (!afterMenuClose.current) return
      event.preventDefault()
      afterMenuClose.current()
      afterMenuClose.current = undefined
    },
    dialog: target && <Dialog size={addFirst ? 'sm' : 'md'} open title={addFirst ? 'Add to your Library first?' : target.action === 'copy' ? 'Copy to Notebook' : 'Move to Notebook'} onClose={saving ? undefined : close} footer={<>
      <Button ref={cancelButton} variant="ghost" disabled={saving} onClick={close}>Cancel</Button>
      {target.action === 'copy' && <Button variant="primary" disabled={!selected.length} loading={saving} onClick={() => void copy(addFirst)}>{addFirst ? 'Add and copy' : 'Copy'}</Button>}
      {addFirst && target.action === 'move' && moveDestination && <Button variant="primary" loading={saving} onClick={() => void move(moveDestination, true)}>Add and move</Button>}
    </>}>
      {addFirst ? <p className="m-0 text-body">A Source outside the Library can only be in one Notebook.</p> : <>
        <SearchField data-autofocus label="Find a Notebook" value={query} onChange={setQuery} disabled={saving} />
        {visible.length ? <List aria-label="Notebooks">{visible.map(item => {
          if (target.action === 'move') return <ListRow key={item.id} title={item.title} onOpen={() => void move(item)} />
          const existing = target.existing.includes(item.id)
          return <div role="listitem" key={item.id}>
            <Checkbox aria-label={item.title} aria-describedby={existing ? `${reasonId}-${item.id}` : undefined} checked={existing || selected.includes(item.id)} disabled={existing || saving} onChange={checked => setSelected(ids => checked ? [...ids, item.id] : ids.filter(id => id !== item.id))}>{item.title}</Checkbox>
            {existing && <p id={`${reasonId}-${item.id}`} className="m-0 px-3 pb-2 text-meta text-ink-muted">Already in this Notebook</p>}
          </div>
        })}</List> : <EmptyState title="No Notebooks match." action={<Button onClick={() => setQuery('')}>Clear search</Button>}>{null}</EmptyState>}
      </>}
      {error && <p role="alert" className="m-0 text-meta text-danger">{error}</p>}
    </Dialog>,
  }
}
