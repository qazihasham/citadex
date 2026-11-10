import { useRef, useState } from 'react'
import type { Source } from '../../shared/citadex'
import { Button, Dialog } from './components'

export function useLibraryDeletion(onError: (message: string) => void, onDeleted: (sourceId: string) => void) {
  const [target, setTarget] = useState<{ source: Pick<Source, 'id' | 'title'>; notebooks: { id: string; title: string }[] }>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const afterMenuClose = useRef<(() => void) | undefined>(undefined)

  async function open(source: Pick<Source, 'id' | 'title'>, trigger?: HTMLButtonElement) {
    const menuClosed = new Promise<void>(resolve => {
      afterMenuClose.current = () => { trigger?.focus(); resolve() }
    })
    try {
      const [usage] = await Promise.all([window.citadex.library.sourceUsage(source.id), menuClosed])
      setError(undefined)
      setTarget({ source, notebooks: usage.notebooks })
    } catch { onError('Could not load Source usage. Try again.') }
  }

  async function confirm() {
    if (!target || saving) return
    setSaving(true)
    setError(undefined)
    try {
      await window.citadex.library.deleteFromLibrary(target.source.id)
      onDeleted(target.source.id)
      setTarget(undefined)
    } catch { setError('Could not delete the Source from your Library. Try again.') }
    finally { setSaving(false) }
  }

  function close() { if (!saving) setTarget(undefined) }

  return {
    open,
    onMenuCloseAutoFocus: (event: Event) => {
      if (!afterMenuClose.current) return
      event.preventDefault()
      afterMenuClose.current()
      afterMenuClose.current = undefined
    },
    dialog: target && <Dialog open title={`Delete “${target.source.title}” from your Library?`} onClose={saving ? undefined : close} footer={<>
      <Button data-autofocus variant="ghost" disabled={saving} onClick={close}>Cancel</Button>
      <Button variant="danger" loading={saving} onClick={() => void confirm()}>Delete from Library</Button>
    </>}>
      <p className="m-0 text-body">{target.notebooks.length
        ? `It's used in ${target.notebooks.length} ${target.notebooks.length === 1 ? 'Notebook' : 'Notebooks'} and will be removed from them. You can restore it from Trash for 30 days.`
        : "It isn't in any Notebook. You can restore it from Trash for 30 days."}</p>
      {target.notebooks.length > 0 && <div className="text-meta text-ink-muted">
        {target.notebooks.slice(0, 5).map(notebook => <p key={notebook.id} className="m-0 break-words">{notebook.title}</p>)}
        {target.notebooks.length > 5 && <p className="m-0">and {target.notebooks.length - 5} more</p>}
      </div>}
      {error && <p role="alert" className="m-0 text-meta text-danger">{error}</p>}
    </Dialog>,
  }
}
