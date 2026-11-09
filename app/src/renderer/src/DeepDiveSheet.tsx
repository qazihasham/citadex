import { useEffect, useId, useState } from 'react'
import type { Source } from '../../shared/citadex'
import { DEFAULT_DEEP_DIVE_MINUTES, DEEP_DIVE_MINUTES } from '../../shared/deep-dive'
import type { DeepDiveInput } from '../../shared/deep-dive'
import { lineUpFromDefault } from '../../shared/podcast-line-up'
import { Button, Dialog, SegmentedControl, SourceRow, useToast } from './components'

type DeepDiveSheetProps = {
  notebookId: string
  sources: Source[]
  onClose: () => void
  onRetrySource: (sourceId: string) => void
}

export function DeepDiveSheet({ notebookId, sources, onClose, onRetrySource }: DeepDiveSheetProps) {
  const [minutes, setMinutes] = useState<DeepDiveInput['minutes']>(DEFAULT_DEEP_DIVE_MINUTES)
  const [selectedSources, setSelectedSources] = useState<string[]>([])
  const reasonId = useId()
  const { showToast } = useToast()
  const readySourceIds = sources.filter(source => source.state === 'ready' && selectedSources.includes(source.id)).map(source => source.id)

  useEffect(() => {
    let active = true
    void window.citadex.workspace.studioSourceSelection(notebookId).then(selection => { if (active) setSelectedSources(selection) })
    return () => { active = false }
  }, [notebookId, sources.length])

  async function changeSourceSelection(sourceId: string, checked: boolean) {
    const next = checked ? [...selectedSources, sourceId] : selectedSources.filter(id => id !== sourceId)
    setSelectedSources(next)
    await window.citadex.workspace.setStudioSourceSelection(notebookId, next)
  }

  async function generate() {
    if (!readySourceIds.length) return
    try {
      const lineUp = lineUpFromDefault(await window.citadex.lineUp.getDefault())
      await window.citadex.jobs.startDeepDive(notebookId, { minutes, sourceIds: readySourceIds, lineUp })
      onClose()
    } catch { showToast({ message: 'Could not start the Deep Dive. Try again.', tone: 'danger' }) }
  }

  return <Dialog open title="Deep Dive Audio" icon="play" color="cobalt" onClose={onClose} footer={<>
    {!readySourceIds.length && <span id={reasonId} className="text-meta text-ink-muted">Tick at least one Source</span>}
    <Button variant="primary" size="lg" className="max-compact:w-full" disabled={!readySourceIds.length} aria-describedby={!readySourceIds.length ? reasonId : undefined} onClick={() => void generate()}>Generate now</Button>
  </>}>
    <div className="flex min-w-0 flex-col gap-2">
      <p className="m-0 text-body font-medium">Length (minutes)</p>
      <SegmentedControl label="Length (minutes)" options={DEEP_DIVE_MINUTES.map(value => ({ value: String(value), label: String(value) }))} value={String(minutes)} onChange={value => { const selected = DEEP_DIVE_MINUTES.find(minutes => String(minutes) === value); if (selected !== undefined) setMinutes(selected) }} />
    </div>
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 text-body font-medium">Sources</legend>
      <div className="-mx-3 flex flex-col">{sources.map(item => <SourceRow key={item.id} name={item.title} icon={item.type === 'pptx' ? 'slides' : item.type === 'xlsx' ? 'spreadsheet' : 'doc'} status={item.state} progress={item.progress} error={item.error ?? undefined} onRetry={() => onRetrySource(item.id)} checked={selectedSources.includes(item.id)} disabledReason={item.state === 'ready' ? undefined : 'Available when reading finishes'} onChange={checked => void changeSourceSelection(item.id, checked)} notebookOnly={item.notebookOnly} path={item.storedPath} changedOnDisk={item.changedOnDisk} missingOnDisk={item.missingOnDisk} />)}</div>
    </fieldset>
  </Dialog>
}
