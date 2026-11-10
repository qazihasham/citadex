import { useRef, useState } from 'react'
import type { BibliographicDetails } from '../../shared/citadex'
import type { BibDetails } from './components'

export function useBibliographicDetails(onError: (message: string) => void, onSaved?: () => void) {
  const [editing, setEditing] = useState<{ sourceId: string; details: BibliographicDetails; initial: BibDetails; value: BibDetails }>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [citationKeyError, setCitationKeyError] = useState<string>()
  const afterMenuClose = useRef<(() => void) | undefined>(undefined)

  async function open(sourceId: string, trigger?: HTMLButtonElement) {
    // Let the menu restore its trigger before Dialog captures the return-focus target.
    const menuClosed = new Promise<void>(resolve => {
      afterMenuClose.current = () => { trigger?.focus(); resolve() }
    })
    try {
      const [details] = await Promise.all([window.citadex.library.details(sourceId), menuClosed])
      const value: BibDetails = { ...details.fields, type: details.fields.type || 'other' }
      setEditing({ sourceId, details, initial: value, value })
      setError(undefined)
      setCitationKeyError(undefined)
    } catch { onError('Could not load Bibliographic details. Try again.') }
  }

  function close() { if (!saving) setEditing(undefined) }

  async function save() {
    if (!editing || saving) return
    const partial = Object.fromEntries(Object.entries(editing.value).filter(([field, value]) =>
      JSON.stringify(value) !== JSON.stringify(editing.initial[field as keyof BibDetails])))
    setSaving(true)
    setError(undefined)
    setCitationKeyError(undefined)
    try {
      await window.citadex.library.setDetails(editing.sourceId, partial)
      setEditing(undefined)
      onSaved?.()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : ''
      if (message.startsWith('Citation key')) setCitationKeyError(message)
      else setError('Could not save Bibliographic details. Try again.')
    }
    finally { setSaving(false) }
  }

  return {
    open, close, save, saving, error,
    onMenuCloseAutoFocus: (event: Event) => {
      if (!afterMenuClose.current) return
      event.preventDefault()
      afterMenuClose.current()
      afterMenuClose.current = undefined
    },
    fields: editing ? {
      value: editing.value, origins: editing.details.origins, aiPage: editing.details.aiPages, citationKeyError,
      onChange: (value: BibDetails) => setEditing({ ...editing, value }),
    } : undefined,
  }
}
