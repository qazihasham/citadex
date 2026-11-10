import { useRef, useState } from 'react'
import type { Tag } from '../../shared/citadex'

// The picker uses names; the bridge stores IDs. Keep that translation at the screen boundary.
export function useNotebookTagPicker(onError: (message: string) => void, onSaved?: (id: string, names: string[], tags: Tag[]) => void) {
  const triggers = useRef(new Map<string, HTMLButtonElement>())
  const opening = useRef(false)
  const catalog = useRef<Tag[]>([])
  const pending = useRef<Promise<void>>(Promise.resolve())
  const creation = useRef<Promise<Tag> | undefined>(undefined)
  const [target, setTarget] = useState<{ id: string; anchor: HTMLButtonElement }>()
  const [pickerOpen, setPickerOpen] = useState(false)
  const [tags, setTags] = useState<string[]>([])
  const [value, setValue] = useState<string[]>([])

  async function open(id: string, triggerKey = id) {
    const anchor = triggers.current.get(triggerKey)
    if (!anchor) return
    opening.current = true
    try {
      const [all, applied] = await Promise.all([window.citadex.tags.list('notebook'), window.citadex.tags.notebookTags(id)])
      catalog.current = all
      setTags(all.map(tag => tag.name))
      setValue(applied.map(tag => tag.name))
      setTarget({ id, anchor })
      setPickerOpen(true)
    } catch { onError('Could not load Notebook tags. Try again.'); opening.current = false }
  }

  function onChange(next: string[]) {
    if (!target) return
    const id = target.id
    const created = creation.current
    creation.current = undefined
    setValue(next)
    pending.current = pending.current.then(async () => {
      if (created) {
        const tag = await created
        catalog.current = [...catalog.current.filter(item => item.id !== tag.id), tag]
        setTags(catalog.current.map(item => item.name))
      }
      const ids = next.map(name => {
        const tag = catalog.current.find(item => item.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())
        if (!tag) throw new Error('Tag not found')
        return tag.id
      })
      await window.citadex.tags.setNotebookTags(id, ids)
      onSaved?.(id, next.map(name => catalog.current.find(tag => tag.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase())!.name).sort((a, b) => a.localeCompare(b)), catalog.current)
    }).catch(async () => {
      onError('Could not save Notebook tags. Try again.')
      try { setValue((await window.citadex.tags.notebookTags(id)).map(tag => tag.name)) } catch { /* Keep the save error visible. */ }
    })
  }

  return {
    triggers, open,
    onMenuCloseAutoFocus: (event: Event) => { if (opening.current) { event.preventDefault(); opening.current = false } },
    picker: { tags, value, onChange, onCreate: (name: string) => { creation.current = window.citadex.tags.create('notebook', name) },
      open: pickerOpen, anchor: target?.anchor, onOpenChange: setPickerOpen },
  }
}
