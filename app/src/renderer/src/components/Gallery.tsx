import { useState } from 'react'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { Icon } from './Icon'
import { Panel, PanelSection } from './Panel'
import { Spinner } from './Spinner'
import { TextField } from './TextField'
import { Select } from './Select'
import { SegmentedControl } from './SegmentedControl'
import { List, ListRow } from './ListRow'
import { Menu } from './Menu'
import { Dialog } from './Dialog'
import { VoiceRow } from './VoiceRow'
import { HostRow } from './HostRow'

const galleryVoices = [
  { id: 'maya', name: 'Maya', description: 'Warm and measured' },
  { id: 'theo', name: 'Theo', description: 'Clear and thoughtful' },
  { id: 'jess', name: 'Jess', description: 'Bright and quick' },
]
const galleryRoles = [{ id: 'lead', name: 'Lead' }, { id: 'curious', name: 'Curious co-host' }]

export function Gallery() {
  const [collapsed, setCollapsed] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [playingVoice, setPlayingVoice] = useState<string | null>('theo')
  return <main className="mx-auto flex w-full max-w-content-max flex-col gap-4 px-6 py-6 max-compact:px-4">
    <h1 className="cx-text-page-title m-0 mb-2">Component gallery</h1>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-icon"><h2 className="m-0 text-base font-semibold" id="gallery-icon">Icon</h2><div className="flex flex-wrap items-center gap-2"><Icon name="plus" /><Icon name="play" size={24} /><Icon name="check" label="Complete" size={18} /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-spinner"><h2 className="m-0 text-base font-semibold" id="gallery-spinner">Spinner</h2><div className="flex flex-wrap items-center gap-2"><Spinner /><Spinner size={24} label="Loading sources" /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-button"><h2 className="m-0 text-base font-semibold" id="gallery-button">Button</h2><div className="flex flex-wrap items-center gap-2">
      <Button variant="primary" size="lg" icon="plus">Add source</Button><Button variant="tonal" iconRight="chevron-right">Continue</Button><Button variant="ghost" size="sm">Cancel</Button><Button variant="danger">Delete</Button><Button disabled>Disabled</Button><Button loading>Saving</Button>
    </div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-icon-button"><h2 className="m-0 text-base font-semibold" id="gallery-icon-button">IconButton</h2><div className="flex flex-wrap items-center gap-2"><IconButton icon="more" label="More options" /><IconButton icon="close" label="Close" variant="round" /><IconButton icon="play" label="Pause playback" pressed /><IconButton icon="trash" label="Disabled action" disabled /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-text-field"><h2 className="m-0 text-base font-semibold" id="gallery-text-field">TextField</h2>
      <TextField label="Notebook title" placeholder="For example, Cognitive science" />
      <TextField label="Role instructions" hint="About 300 characters is recommended." defaultValue="Lead the discussion and explain the key ideas." recommendedLength={300} />
      <TextField label="Notebook name" error="Enter a name for this Notebook." defaultValue="" />
      <div className="flex flex-wrap items-center gap-2"><TextField label="Short instructions" multiline hint="About 300 characters is recommended." defaultValue="A concise instruction." recommendedLength={300} /><TextField label="Long instructions" multiline defaultValue={'A longer instruction. '.repeat(20)} recommendedLength={80} /></div>
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-select"><h2 className="m-0 text-base font-semibold" id="gallery-select">Select</h2><Select label="Language" defaultValue="en" options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'اردو' }, { value: 'es', label: 'Español' }]} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-segmented-control"><h2 className="m-0 text-base font-semibold" id="gallery-segmented-control">SegmentedControl</h2><SegmentedControl label="Host count" defaultValue="2" options={[{ value: '2', label: 'Hosts 2' }, { value: '3', label: 'Hosts 3' }, { value: '4', label: 'Hosts 4', disabled: true, disabledReason: 'This GPU does not have enough memory for four Hosts.' }]} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-panel"><h2 className="m-0 text-base font-semibold" id="gallery-panel">Panel</h2><h3 className="m-0 text-base font-semibold">PanelSection</h3><div className="w-full max-w-panel"><Panel title="Studio" side="right" onCollapse={() => setCollapsed(true)} collapsed={collapsed} onExpand={() => setCollapsed(false)} rail={[{ icon: 'play', label: 'Audio' }, { icon: 'trash', label: 'Trash' }]}>
      <PanelSection title="Sources"><p>Sources used by this Notebook.</p></PanelSection><PanelSection title="Artifacts"><p>Artifacts you create appear here.</p></PanelSection>
    </Panel></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-list-row"><h2 className="m-0 text-base font-semibold" id="gallery-list-row">ListRow</h2><List>
      <ListRow title="Cognitive science" meta="Updated today · 12 sources" leading={<span className="grid size-12 shrink-0 place-items-center rounded-md bg-surface-2 font-semibold text-ink-muted" aria-hidden="true">C</span>} trailing={<Menu label="Cognitive science actions" triggerIcon="more" triggerLabel="Cognitive science actions" align="end" items={[{ label: 'Open Notebook', icon: 'chevron-right' }, { label: 'Edit', icon: 'edit' }, { type: 'separator' }, { label: 'Delete', icon: 'trash', danger: true, onSelect: () => setDeleteOpen(true) }]} />} />
      <ListRow title="Language and learning" meta="Updated yesterday · 8 sources" leading={<span className="grid size-12 shrink-0 place-items-center rounded-md bg-surface-2 font-semibold text-ink-muted" aria-hidden="true">L</span>} trailing={<Menu label="Language and learning actions" triggerIcon="more" triggerLabel="Language and learning actions" align="end" items={[{ label: 'Open Notebook', icon: 'chevron-right' }, { label: 'Edit', icon: 'edit' }, { type: 'separator' }, { label: 'Delete', icon: 'trash', danger: true, onSelect: () => setDeleteOpen(true) }]} />} />
    </List><Button variant="danger" onClick={() => setDeleteOpen(true)}>Delete role</Button></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-voice-host-row"><h2 className="m-0 text-base font-semibold" id="gallery-voice-host-row">VoiceRow and HostRow</h2>
      <List>{galleryVoices.map(voice => <VoiceRow key={voice.id} voice={voice} playing={playingVoice === voice.id} onTogglePreview={() => setPlayingVoice(current => current === voice.id ? null : voice.id)} />)}</List>
      <List>
        <HostRow index={1} voices={galleryVoices.map(voice => ({ ...voice, ...(voice.id === 'jess' ? { usedBy: 2 } : {}) }))} voiceId="maya" onVoiceChange={() => {}} roles={galleryRoles} roleId="lead" onRoleChange={() => {}} previewing={false} onTogglePreview={() => {}} actions={[{ label: 'Reset to default', onSelect: () => {} }]} />
        <HostRow index={2} voices={galleryVoices} voiceId="theo" onVoiceChange={() => {}} roles={galleryRoles} roleId="curious" onRoleChange={() => {}} previewing onTogglePreview={() => {}} />
      </List>
      <div className="w-full max-w-panel"><List><HostRow index={3} voices={galleryVoices} voiceId="jess" onVoiceChange={() => {}} roles={galleryRoles} roleId="lead" onRoleChange={() => {}} previewing={false} onTogglePreview={() => {}} /></List></div>
    </section>
    <Dialog open={deleteOpen} alert title="Delete role?" onClose={() => setDeleteOpen(false)} footer={<><Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button><Button variant="danger" onClick={() => setDeleteOpen(false)}>Delete role</Button></>}><p>This removes the Role from your Settings.</p></Dialog>
  </main>
}
