import { useRef, useState } from 'react'
import type { LibrarySource, Tag } from '../../shared/citadex'
import { useToast } from './components'

export function useLibraryBulkTags(onError: (message: string) => void, onSaved: () => void) {
  const [target, setTarget] = useState<{ sources: LibrarySource[]; anchor: HTMLButtonElement; catalog: Tag[] }>()
  const [open, setOpen] = useState(false)
  const saving = useRef(false)
  const creation = useRef<Promise<Tag> | undefined>(undefined)
  const { showToast } = useToast()
  const value = target?.catalog.filter(tag => target.sources.every(source => source.tags.includes(tag.name))).map(tag => tag.name) ?? []
  const mixed = target?.catalog.filter(tag => !value.includes(tag.name) && target.sources.some(source => source.tags.includes(tag.name))).map(tag => tag.name) ?? []

  async function openFor(sources: LibrarySource[], anchor: HTMLButtonElement) {
    try {
      const catalog = await window.citadex.tags.list('source')
      setTarget({ sources, anchor, catalog })
      setOpen(true)
    } catch { onError('Could not load Source tags. Try again.') }
  }

  async function change(next: string[]) {
    if (!target || saving.current) return
    saving.current = true
    const created = creation.current
    creation.current = undefined
    try {
      const added = next.find(name => !value.includes(name))
      const removed = value.find(name => !next.includes(name))
      const tag = created ? await created : target.catalog.find(item => item.name === (added ?? removed))
      if (!tag) throw new Error('Tag not found')
      const ids = target.sources.map(source => source.id)
      if (added) await window.citadex.tags.addTagToSources(tag.id, ids)
      else await window.citadex.tags.removeTagFromSources(tag.id, ids)
      setOpen(false)
      showToast({ message: added ? `Tagged ${ids.length} ${ids.length === 1 ? 'Source' : 'Sources'}` : `Removed tag from ${ids.length} ${ids.length === 1 ? 'Source' : 'Sources'}` })
      onSaved()
    } catch { onError('Could not save Source tags. Try again.') }
    finally { saving.current = false }
  }

  return {
    open: openFor,
    picker: { tags: target?.catalog.map(tag => tag.name) ?? [], value, mixed, open, anchor: target?.anchor,
      onOpenChange: setOpen, onChange: (next: string[]) => { void change(next) },
      onCreate: (name: string) => { creation.current = window.citadex.tags.create('source', name) } },
  }
}
