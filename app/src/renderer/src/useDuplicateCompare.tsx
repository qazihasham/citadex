import { useRef, useState } from 'react'
import type { DuplicatePair, DuplicateSource } from '../../shared/citadex'
import { DuplicateCompare, useToast } from './components'

export function useDuplicateCompare(onError: (message: string) => void, onResolved: (replacedSourceId?: string) => void) {
  const [pair, setPair] = useState<DuplicatePair>()
  const saving = useRef(false)
  const { showToast } = useToast()
  const afterMenuClose = useRef<(() => void) | undefined>(undefined)

  async function open(sourceId: string, trigger?: HTMLButtonElement) {
    const menuClosed = trigger ? new Promise<void>(resolve => {
      afterMenuClose.current = () => { trigger.focus(); resolve() }
    }) : Promise.resolve()
    try {
      const [comparison] = await Promise.all([window.citadex.duplicates.forSource(sourceId), menuClosed])
      setPair(comparison ?? undefined)
    } catch { onError('Could not load the Possible duplicate. Try again.') }
  }

  async function restore(olderId: string) {
    try {
      await window.citadex.workspace.restoreTrashItem(olderId)
      onResolved()
    } catch { showToast({ message: 'Could not restore the Source. Try again.', tone: 'danger' }) }
  }

  async function resolve(action: 'keepBoth' | 'replace') {
    if (!pair || saving.current) return
    saving.current = true
    try {
      await window.citadex.duplicates[action](pair.newer.id, pair.older.id)
      setPair(undefined)
      onResolved(action === 'replace' ? pair.older.id : undefined)
      if (action === 'replace') showToast({ message: 'Replaced. The older copy is in Trash.', action: 'Undo', onAction: () => void restore(pair.older.id) })
    } catch { onError(action === 'replace' ? 'Could not replace the Source. Try again.' : 'Could not keep both Sources. Try again.') }
    finally { saving.current = false }
  }

  const compared = (source: DuplicateSource) => ({
    title: source.title, details: { ...source.details.fields, type: source.details.fields.type || 'other' as const },
    notebooks: source.notebooks, added: new Date(source.added),
  })

  return {
    open,
    onMenuCloseAutoFocus: (event: Event) => {
      if (!afterMenuClose.current) return
      event.preventDefault()
      afterMenuClose.current()
      afterMenuClose.current = undefined
    },
    dialog: pair && <DuplicateCompare open older={compared(pair.older)} newer={compared(pair.newer)}
      onClose={() => { if (!saving.current) setPair(undefined) }}
      onKeepBoth={() => void resolve('keepBoth')} onReplace={() => void resolve('replace')} />,
  }
}
