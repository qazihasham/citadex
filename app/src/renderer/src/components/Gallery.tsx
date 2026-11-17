import { useState, type ComponentProps } from 'react'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { Icon } from './Icon'
import { Panel, PanelSection } from './Panel'
import { Spinner } from './Spinner'
import { TextField } from './TextField'
import { Select } from './Select'
import { SegmentedControl } from './SegmentedControl'
import { Tabs } from './Tabs'
import { List, ListRow } from './ListRow'
import { Menu } from './Menu'
import { Dialog } from './Dialog'
import { VoiceRow } from './VoiceRow'
import { HostRow } from './HostRow'
import { AppBar } from './AppBar'
import { AppIcon } from './AppIcon'
import { CardGrid } from './CardGrid'
import { EmptyState } from './EmptyState'
import { NotebookCard } from './NotebookCard'
import { ThemeCard } from './ThemeCard'
import { ProjectCard } from './ProjectCard'
import { ColorPicker } from './ColorPicker'
import { ColorField } from './ColorField'
import { Checkbox } from './Checkbox'
import { Switch } from './Switch'
import { Badge } from './Badge'
import { Progress } from './Progress'
import { SourceRow } from './SourceRow'
import { SetupCheck } from './SetupCheck'
import { Dropzone } from './Dropzone'
import { SearchField } from './SearchField'
import { ToastProvider, useToast } from './Toast'
import { ResizableSplit } from './ResizableSplit'
import { Composer } from './Composer'
import { ChatMessage } from './ChatMessage'
import { SourceViewer } from './SourceViewer'
import { Chip, CitationChip, DetailsFields, DuplicateCompare, Equation, MathText, FigureGrid, JobList, JobRow, LibraryRow, NoteEditor, Tag, TagPicker, OptionCards, OutputRow, PodcastPlayer, VideoPlayer, SelectionBar, StudioTile, TranscriptChapter, TranscriptLine, VerificationReport, ZoomField, FontPicker, type BibDetails, type ComparedSource } from './index'
import figurePage4Url from './gallery-assets/figure-page-4.png?url'
import figurePage7Url from './gallery-assets/figure-page-7.png?url'
import goldenPdfUrl from '../../../../../fixtures/golden/sensors-24-05045.pdf?url'

const galleryVoices = [
  { id: 'maya', name: 'Maya', description: 'Warm and measured' },
  { id: 'theo', name: 'Theo', description: 'Clear and thoughtful' },
  { id: 'jess', name: 'Jess', description: 'Bright and quick' },
]
const galleryRoles = [{ id: 'lead', name: 'Lead' }, { id: 'curious', name: 'Curious co-host' }]
const galleryCitation = { id: 'learning-p5', n: 1, quote: 'Learning improved after spaced practice.', sourceTitle: 'Learning and memory', page: 'p. 5' }
const galleryUnits = [{ text: 'Spaced practice improves long-term recall', citations: [galleryCitation] }, { text: ', especially when learners revisit ideas over time.', citations: [galleryCitation] }]
const galleryRemoved = [{ text: 'The method works for every learner.', reason: 'The Sources do not support this claim.' }]
const galleryAudio = 'citadex-media://voices/ethan/preview.wav'
const galleryVerificationCounts = { units: 48, factual: 31, connective: 17, citations: 34, passed: 26, repaired: 3, cut: 2 }
const galleryVerificationItems = [
  { outcome: 'repaired' as const, text: 'The rate increased by 18%.', finalText: 'The rate increased by 8%.', reason: 'The cited quote says 8%.', check: 'deterministic' as const, sourceTitle: 'My synthesis', yourNote: true },
  { outcome: 'cut' as const, text: 'This proves the approach works for everyone.', reason: 'The Sources do not support this conclusion.', check: 'semantic' as const },
]

export function Gallery() {
  return <ToastProvider><GalleryContent /></ToastProvider>
}

function GalleryContent() {
  const [collapsed, setCollapsed] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [playingVoice, setPlayingVoice] = useState<string | null>('theo')
  const [projectHue, setProjectHue] = useState<ComponentProps<typeof ColorPicker>['value']>('project-ocean')
  const [galleryColor, setGalleryColor] = useState('#1F2430')
  const [search, setSearch] = useState('')
  const [addedFiles, setAddedFiles] = useState<File[]>([])
  const [librarySelection, setLibrarySelection] = useState(['Library learning study'])
  const [rowComparison, setRowComparison] = useState(false)
  const [showReadingTag, setShowReadingTag] = useState(true)
  const [tagFilter, setTagFilter] = useState('All')
  const [sourceTags, setSourceTags] = useState(['AI', 'HCI', 'Reading list'])
  const [selectedTags, setSelectedTags] = useState(['HCI'])
  const [mixedTags, setMixedTags] = useState(['AI'])
  const [newTags, setNewTags] = useState<string[]>([])
  const [selectedNewTags, setSelectedNewTags] = useState<string[]>([])
  const [queueExamples, setQueueExamples] = useState<ComponentProps<typeof JobList>['jobs']>([
    { id: 'gallery-queued', title: 'Learning deck', tool: 'Slides', notebook: 'Learning', state: 'queued', icon: 'slides', color: 'indigo' },
    { id: 'gallery-paused', title: 'Methods audio', tool: 'Audio', notebook: 'Methods', state: 'paused', icon: 'play', color: 'cobalt' },
  ])
  const { showToast } = useToast()
  return <main className="mx-auto flex w-full max-w-content-max flex-col gap-4 px-6 py-6 max-compact:px-4">
    <h1 className="cx-text-page-title m-0 mb-2">Component gallery</h1>
    <section className="flex min-w-0 flex-col gap-3" aria-labelledby="gallery-theme-card">
      <h2 className="m-0 text-panel-title font-semibold" id="gallery-theme-card">ThemeCard</h2>
      <CardGrid>
        <ThemeCard theme={{ id: 'paper', name: 'Paper', builtIn: true, edited: false, isDefault: true, tokens: {}, illustrationStyle: 'vector', illustrationPalette: '' }} illustrationStyleName="Vector" onOpen={() => {}} onAction={() => {}} />
        <ThemeCard theme={{ id: 'vivid', name: 'Vivid', builtIn: true, edited: true, isDefault: false, tokens: {}, illustrationStyle: 'soft-3d', illustrationPalette: '' }} illustrationStyleName="Soft 3D" onOpen={() => {}} onAction={() => {}} />
        <ThemeCard theme={{ id: 'my-theme', name: 'My theme', builtIn: false, edited: false, isDefault: false, tokens: {}, illustrationStyle: 'vector', illustrationPalette: '' }} illustrationStyleName="Vector" onOpen={() => {}} onAction={() => {}} />
      </CardGrid>
    </section>
    <BibliographicGallery />
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-job-row">
      <h2 className="m-0 text-panel-title font-semibold" id="gallery-job-row">JobRow and JobList</h2>
      <ul className="m-0 flex list-none flex-col p-0" aria-label="Running">
        <JobRow job={{ id: 'gallery-running', title: 'Research video', tool: 'Video', notebook: 'Learning', state: 'running', step: 'Drawing Illustrations · Illustration 4 of 9', progress: 0.44 }} icon="video" color="berry" onAction={() => {}} />
        <JobRow job={{ id: 'gallery-waiting', title: 'Memory audio', tool: 'Audio', notebook: 'Learning', state: 'waiting' }} icon="play" color="cobalt" onAction={() => {}} />
      </ul>
      <JobList jobs={queueExamples} label="Queued" onAction={() => {}} onMove={(id, toIndex) => setQueueExamples(current => {
        const moved = current.find(job => job.id === id)
        if (!moved) return current
        const next = current.filter(job => job.id !== id)
        next.splice(toIndex, 0, moved)
        return next
      })} />
      <ul className="m-0 flex list-none flex-col p-0" aria-label="Finished">
        <JobRow job={{ id: 'gallery-failed', title: 'Evidence video', tool: 'Video', notebook: 'Methods', state: 'failed', error: 'The video engine closed. Your script is kept.' }} icon="video" color="berry" onAction={() => {}} />
        <JobRow job={{ id: 'gallery-done', title: 'Finished deck', tool: 'Slides', notebook: 'Learning', state: 'done' }} icon="slides" color="indigo" onAction={() => {}} />
      </ul>
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-zoom-field">
      <h2 className="m-0 text-panel-title font-semibold" id="gallery-zoom-field">ZoomField</h2>
      <div className="flex flex-wrap items-center gap-4">
        <ZoomField value="fit" fitPercent={88} onChange={() => {}} />
        <ZoomField value={75} fitPercent={88} onChange={() => {}} />
        <ZoomField value={45} fitPercent={88} onChange={() => {}} />
        <ZoomField value={25} fitPercent={88} onChange={() => {}} />
        <ZoomField value={400} fitPercent={88} onChange={() => {}} />
      </div>
    </section>
    <DuplicateCompare open={rowComparison} older={galleryOlder} newer={galleryNewer} onClose={() => setRowComparison(false)} onKeepBoth={() => { setRowComparison(false); showToast({ message: 'Kept both Sources' }) }} onReplace={() => { setRowComparison(false); showToast({ message: 'Replaced. The older copy is in Trash.' }) }} />
    <NoteGallery />
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-library-row">
      <h2 id="gallery-library-row" className="m-0 text-panel-title font-semibold">LibraryRow</h2>
      <List role="grid" aria-label="Library Sources">
        {[
          { title: 'Library learning study', icon: 'doc' as const, authors: 'Ng, Patel et al.', year: 2024, tags: ['HCI', 'AI'], notebookCount: 3 },
          { title: 'A very long Source title about learning, cognition and the design of research methods that truncates in a narrow Library row', icon: 'slides' as const, tags: ['Research methods', 'Reading list', 'HCI', 'AI', 'CG'], notebookCount: 0 },
          { title: 'Learning study preprint', icon: 'doc' as const, authors: 'Ng, Patel et al.', year: 2023, tags: [], notebookCount: 1, badge: 'Possible duplicate' as const },
          { title: 'Learning study results', icon: 'spreadsheet' as const, tags: ['Research'], notebookCount: 2, badge: 'Enriching' as const },
          { title: 'Your research reflections', icon: 'doc' as const, tags: ['Reading list'], notebookCount: 0, yourNote: true },
        ].map(example => <LibraryRow key={example.title} {...example} added={new Date(2026, 2, 18)} onCompareDuplicate={() => setRowComparison(true)} checked={librarySelection.includes(example.title)} onCheckedChange={example.yourNote ? undefined : checked => setLibrarySelection(previous => checked ? [...previous, example.title] : previous.filter(title => title !== example.title))} onOpen={() => showToast({ message: `Opened ${example.title}` })} actions={[
          { label: 'Open', onSelect: () => showToast({ message: `Opened ${example.title}` }) },
          { label: 'Rename', onSelect: () => showToast({ message: 'Rename selected' }) },
          { label: 'Bibliographic details', onSelect: () => showToast({ message: 'Bibliographic details selected' }) },
          { label: 'Tags', onSelect: () => showToast({ message: 'Tags selected' }) },
          { label: 'Copy to Notebook', onSelect: () => showToast({ message: 'Copy to Notebook selected' }) },
          { label: 'Delete from Library', danger: true, onSelect: () => showToast({ message: 'Delete from Library selected' }) },
        ]} />)}
      </List>
    </section>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-selection-bar">
      <h2 id="gallery-selection-bar" className="m-0 text-panel-title font-semibold">SelectionBar</h2>
      <SelectionBar count={1} total={24} onSelectAll={() => {}} onClear={() => {}} actions={[{ label: 'Copy to Notebook', onClick: () => {} }, { label: 'Tags', onClick: () => {} }, { label: 'Delete from Library', variant: 'danger', onClick: () => {} }]} />
      <SelectionBar count={24} total={24} onSelectAll={() => {}} onClear={() => {}} actions={[{ label: 'Copy to Notebook', onClick: () => {} }, { label: 'Tags', onClick: () => {} }]} />
      <div className="w-full max-w-panel"><SelectionBar count={4} total={24} onSelectAll={() => {}} onClear={() => {}} actions={[{ label: 'Copy to Notebook', onClick: () => {} }, { label: 'Tags', onClick: () => {} }, { label: 'Delete from Library', variant: 'danger', onClick: () => {} }]} /></div>
    </section>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-tag">
      <h2 id="gallery-tag" className="m-0 text-panel-title font-semibold">Tag</h2>
      <div className="flex min-w-0 flex-wrap items-center gap-2"><Tag>Research</Tag>{showReadingTag && <Tag onRemove={() => setShowReadingTag(false)}>Reading list</Tag>}<Tag>A long Source tag name that truncates when there is no room</Tag></div>
    </section>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-chip">
      <h2 id="gallery-chip" className="m-0 text-panel-title font-semibold">Chip</h2>
      <div className="flex min-w-0 flex-wrap items-center gap-2">{[{ label: 'All', count: 12 }, { label: 'Research', count: 8 }, { label: 'Reading list', count: 0 }].map(filter => <Chip key={filter.label} selected={tagFilter === filter.label} count={filter.count} onClick={() => setTagFilter(filter.label)}>{filter.label}</Chip>)}<Chip shape="add" icon="plus" onClick={() => showToast({ message: 'New tag selected' })}>New tag</Chip></div>
      <div className="flex min-w-0 flex-wrap items-center gap-2"><Chip shape="pill" icon="plus" selected={tagFilter === 'Summarise'} onClick={() => setTagFilter('Summarise')}>Summarise</Chip><Chip shape="outline" icon="upload">Upload files</Chip><Chip disabled>Unavailable filter</Chip><Chip>A long filter label that truncates when there is no room</Chip></div>
    </section>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-tag-picker">
      <h2 id="gallery-tag-picker" className="m-0 text-panel-title font-semibold">TagPicker</h2>
      <div className="flex flex-wrap items-center gap-2">
        <TagPicker tags={sourceTags} value={selectedTags} mixed={mixedTags} onChange={next => { setSelectedTags(next); setMixedTags(previous => previous.filter(tag => !next.includes(tag))) }} onCreate={name => setSourceTags(previous => [...previous, name])}><Button>Choose Source tags</Button></TagPicker>
        <TagPicker tags={newTags} value={selectedNewTags} onChange={setSelectedNewTags} onCreate={name => setNewTags(previous => [...previous, name])}><Button>Add first tag</Button></TagPicker>
        {selectedTags.map(tag => <Tag key={tag}>{tag}</Tag>)}
      </div>
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-appbar"><h2 className="m-0 text-panel-title font-semibold" id="gallery-appbar">AppBar</h2><AppBar tabs={<div className="flex min-w-max items-center gap-2"><Button variant="tonal" size="sm">Home</Button><Button variant="ghost" size="sm">Library</Button><Button variant="ghost" size="sm">Settings</Button></div>} search={<TextField label="Search your Library" placeholder="Search notebooks" />} queueCount={4} onToggleQueue={() => {}} end={<IconButton icon="settings" label="Settings" />} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-tabs"><h2 className="m-0 text-panel-title font-semibold" id="gallery-tabs">Tabs</h2><Tabs label="Home sections" defaultValue="notebooks" items={[{ value: 'notebooks', label: 'Notebooks' }, { value: 'library', label: 'Library', icon: 'book' }, { value: 'collections', label: 'Collections' }]} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-appicon"><h2 className="m-0 text-panel-title font-semibold" id="gallery-appicon">AppIcon</h2><div className="flex flex-wrap items-end gap-3"><AppIcon size="sm" color="cobalt" /><AppIcon size="md" color="project-pine" /><AppIcon size="lg" color="project-ocean" /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-color-picker"><h2 className="m-0 text-panel-title font-semibold" id="gallery-color-picker">ColorPicker</h2><div className="flex items-center gap-3"><ColorPicker value={projectHue} label="Project colour" onChange={setProjectHue} /><ColorPicker value="project-pine" label="Disabled Project colour" onChange={() => {}} disabled /></div></section>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-color-field"><h2 className="m-0 text-panel-title font-semibold" id="gallery-color-field">ColorField</h2>
      <ColorField label="Background" value={galleryColor} onChange={setGalleryColor} />
      <ColorField label="Invalid input example" value="#1F2430" onChange={() => {}} />
      <ColorField label="Ink" value="#FFFFFF" onChange={() => {}} error="Ink needs more contrast with the background (3.1:1; at least 4.5:1)" />
      <ColorField label="Disabled accent" value="#AABBCC" onChange={() => {}} disabled />
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-cards"><h2 className="m-0 text-panel-title font-semibold" id="gallery-cards">NotebookCard, ProjectCard and CardGrid</h2><CardGrid><NotebookCard title="Cognitive science" tags={['Research', 'Industry']} meta="Mar 18, 2026 · 1 source" color="project-pine" href="#cognitive-science" /><NotebookCard title="Notes outside a Project" meta="Updated today · 3 sources" href="#unassigned" /><ProjectCard title="Research methods" count={3} updated="2h ago" description="Studies of learning and cognition." color="project-ocean" pattern="rings" href="#research" /><ProjectCard title="Language learning" count={1} color="project-plum" pattern="tiles" href="#language" /><ProjectCard title="Human computer interaction" count={8} meta="Updated yesterday" color="project-moss" pattern="arches" href="#hci" /></CardGrid></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-empty-state"><h2 className="m-0 text-panel-title font-semibold" id="gallery-empty-state">EmptyState</h2><EmptyState icon="search" title="No notebooks yet" action={<Button variant="primary" icon="plus">New notebook</Button>}>Create a Notebook to keep your Sources and Chats together.</EmptyState></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-icon"><h2 className="m-0 text-panel-title font-semibold" id="gallery-icon">Icon</h2><div className="flex flex-wrap items-center gap-2"><Icon name="plus" /><Icon name="play" size={24} /><Icon name="check" label="Complete" size={18} /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-spinner"><h2 className="m-0 text-panel-title font-semibold" id="gallery-spinner">Spinner</h2><div className="flex flex-wrap items-center gap-2"><Spinner /><Spinner size={24} label="Loading sources" /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-checkbox"><h2 className="m-0 text-panel-title font-semibold" id="gallery-checkbox">Checkbox</h2><div className="flex flex-col"><Checkbox defaultChecked>Include source</Checkbox><Checkbox>Unchecked source</Checkbox><Checkbox disabled>Unavailable source</Checkbox></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-switch"><h2 className="m-0 text-panel-title font-semibold" id="gallery-switch">Switch</h2><div className="flex flex-col gap-4"><Switch label="Ask about Sources" description="Find Sources left outside a Notebook." defaultChecked /><Switch label="Include source suggestions" /><Switch label="Unavailable setting" disabled /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-badge"><h2 className="m-0 text-panel-title font-semibold" id="gallery-badge">Badge</h2><div className="flex flex-wrap items-center gap-2"><Badge>Neutral</Badge><Badge tone="warning">Changed on disk</Badge><Badge tone="danger">Failed</Badge></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-progress"><h2 className="m-0 text-panel-title font-semibold" id="gallery-progress">Progress</h2><Progress value={42} max={100} label="Source indexing" /><Progress label="Preparing sources" showValue={false} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-source-row"><h2 className="m-0 text-panel-title font-semibold" id="gallery-source-row">SourceRow</h2><div className="flex w-full max-w-panel flex-col">
      <SourceRow name="Cognitive science.pdf" icon="doc" />
      <SourceRow name="My synthesis" icon="doc" yourNote />
      <SourceRow name="Learning study published.pdf" icon="doc" possibleDuplicate onCompareDuplicate={() => setRowComparison(true)} />
      <SourceRow name="Enriching source.pdf" icon="doc" enriching={{ step: 'figures', done: 3, total: 12 }} />
      <SourceRow name="Queued chapter.pdf" icon="doc" status="queued" />
      <SourceRow name="Presentation.pptx" icon="slides" status="reading" progress={{ current: 4, total: 18 }} />
      <SourceRow name="Spreadsheet.xlsx" icon="spreadsheet" status="indexing" />
      <SourceRow name="Notebook-only source with a very long title that truncates.pdf" icon="doc" notebookOnly path="C:/Research/notebook-only.pdf" changedOnDisk actions={<Menu label="More options for Notebook-only source" triggerIcon="more" triggerContext="Notebook-only source" items={[{ label: 'Re-read' }, { label: 'Add to Library' }]} />} />
      <SourceRow name="Missing source.pdf" icon="doc" notebookOnly path="C:/Research/missing.pdf" missingOnDisk actions={<Menu label="More options for Missing source.pdf" triggerIcon="more" triggerContext="Missing source.pdf" items={[{ label: 'Locate file' }, { label: 'Remove from Notebook' }]} />} />
      <SourceRow name="Failed import.xlsx" icon="spreadsheet" status="failed" error="The spreadsheet could not be read." onRetry={() => {}} actions={<Menu label="More options for Failed import.xlsx" triggerIcon="more" triggerContext="Failed import.xlsx" items={[{ label: 'Remove from Notebook' }]} />} />
    </div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-figure-grid"><h2 className="m-0 text-panel-title font-semibold" id="gallery-figure-grid">FigureGrid</h2>
      <FigureGrid figures={[{ id: 'figure-one', src: figurePage4Url, caption: 'A detailed caption from the Source that demonstrates how figure text is presented in the catalogue.', page: 4 }, { id: 'figure-two', src: figurePage7Url, caption: 'Sensor placement and study overview', page: 7 }]} onOpen={() => {}} />
      <FigureGrid state="finding" />
      <FigureGrid state="empty" />
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-studio-tile"><h2 className="m-0 text-panel-title font-semibold" id="gallery-studio-tile">StudioTile</h2><div className="grid grid-cols-1 gap-2 compact:grid-cols-2"><StudioTile label="Audio overview" description="A conversation about your sources." icon="play" color="cobalt" onClick={() => {}} badge="New" /><StudioTile label="Slides" description="A visual summary of key ideas." icon="slides" color="indigo" onClick={() => {}} /><StudioTile label="Video overview" description="A guided video from your sources." icon="slides" color="berry" onClick={() => {}} disabledReason="Add a source first." /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-option-cards"><h2 className="m-0 text-panel-title font-semibold" id="gallery-option-cards">OptionCards</h2><OptionCards label="Podcast length" defaultValue="brief" options={[{ value: 'brief', title: 'Brief', description: 'A quick overview.' }, { value: 'standard', title: 'Standard', description: 'A balanced conversation.' }, { value: 'deep', title: 'Deep dive', description: 'A detailed discussion.' }]} /><OptionCards label="Video focus" variant="compact" defaultValue="ideas" options={[{ value: 'ideas', title: 'Key ideas', icon: 'book' }, { value: 'evidence', title: 'Evidence', icon: 'search' }]} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-output-row"><h2 className="m-0 text-panel-title font-semibold" id="gallery-output-row">OutputRow</h2><div className="flex flex-col"><OutputRow title="Queued overview" meta="" icon="play" color="cobalt" job={{ state: 'queued' }} onJobAction={() => {}} /><OutputRow title="Writing the script" meta="" icon="play" color="indigo" job={{ state: 'running', step: 'Writing the script · step 2 of 4', progress: 0.42 }} onJobAction={() => {}} /><OutputRow title="Paused overview" meta="" icon="play" color="indigo" job={{ state: 'paused' }} onJobAction={() => {}} /><OutputRow title="Failed overview" meta="Voicing stopped: the audio engine closed. Your script is kept." icon="play" color="berry" job={{ state: 'failed' }} onJobAction={() => {}} /><OutputRow title="Completed overview" meta="8:22 · Explainer · 1 source · 2d ago" icon="play" color="cobalt" playable job={{ state: 'done' }} onOpen={() => {}} /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-dropzone"><h2 className="m-0 text-panel-title font-semibold" id="gallery-dropzone">Dropzone</h2><Dropzone title="Add Sources" hint="PDF, DOCX, PPTX or XLSX" accept=".pdf,.docx,.pptx,.xlsx" files={addedFiles} maxFiles={5} onFiles={incoming => setAddedFiles(current => [...current, ...incoming])} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-toast"><h2 className="m-0 text-panel-title font-semibold" id="gallery-toast">Toast</h2><div className="flex flex-wrap gap-2"><Button onClick={() => showToast({ message: 'Saved to notes' })}>Show default</Button><Button onClick={() => showToast({ message: 'Could not save the note', tone: 'danger' })}>Show danger</Button><Button onClick={() => showToast({ message: 'Saved to notes', action: 'Undo', onAction: () => showToast({ message: 'Change undone' }) })}>Show with Undo</Button></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-search-field"><h2 className="m-0 text-panel-title font-semibold" id="gallery-search-field">SearchField</h2><SearchField label="Search notebooks" value={search} onChange={setSearch} /><SearchField label="Search notebooks" value="Cognitive science" onChange={() => {}} /><Button variant="ghost" onClick={() => setSearch('No matching notebooks')}>Show no-match state</Button>{search && !['Cognitive science', 'Language learning'].some(title => title.toLowerCase().includes(search.toLowerCase())) && <EmptyState icon="search" title="No notebooks found" action={<Button variant="tonal" onClick={() => setSearch('')}>Clear search</Button>}>Try a different search to find a Notebook.</EmptyState>}</section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-button"><h2 className="m-0 text-panel-title font-semibold" id="gallery-button">Button</h2><div className="flex flex-wrap items-center gap-2">
      <Button variant="primary" size="lg" icon="plus">Add source</Button><Button variant="tonal" iconRight="chevron-right">Continue</Button><Button variant="ghost" size="sm">Cancel</Button><Button variant="danger">Delete</Button><Button disabled>Disabled</Button><Button loading>Saving</Button>
    </div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-icon-button"><h2 className="m-0 text-panel-title font-semibold" id="gallery-icon-button">IconButton</h2><div className="flex flex-wrap items-center gap-2"><IconButton icon="more" label="More options" context="IconButton" /><IconButton icon="close" label="Close" variant="round" /><IconButton icon="play" label="Pause playback" pressed /><IconButton icon="trash" label="Disabled action" disabled /></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-text-field"><h2 className="m-0 text-panel-title font-semibold" id="gallery-text-field">TextField</h2>
      <TextField label="Notebook title" placeholder="For example, Cognitive science" />
      <TextField label="Role instructions" hint="About 300 characters is recommended." defaultValue="Lead the discussion and explain the key ideas." recommendedLength={300} />
      <TextField label="Notebook name" error="Enter a name for this Notebook." defaultValue="" />
      <div className="flex flex-wrap items-center gap-2"><TextField label="Short instructions" multiline hint="About 300 characters is recommended." defaultValue="A concise instruction." recommendedLength={300} /><TextField label="Long instructions" multiline defaultValue={'A longer instruction. '.repeat(20)} recommendedLength={80} /></div>
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-select"><h2 className="m-0 text-panel-title font-semibold" id="gallery-select">Select</h2><Select label="Language" defaultValue="en" options={[{ value: 'en', label: 'English' }, { value: 'ur', label: 'اردو' }, { value: 'es', label: 'Español' }]} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-font-picker"><h2 className="m-0 text-panel-title font-semibold" id="gallery-font-picker">FontPicker</h2><FontPicker label="Display font" value="Lora" originalFont="Inter" onChange={() => {}} system={['Arial', 'Segoe UI']} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-segmented-control"><h2 className="m-0 text-panel-title font-semibold" id="gallery-segmented-control">SegmentedControl</h2><SegmentedControl label="Host count" defaultValue="2" options={[{ value: '2', label: 'Hosts 2' }, { value: '3', label: 'Hosts 3' }, { value: '4', label: 'Hosts 4', disabled: true, disabledReason: 'This GPU does not have enough memory for four Hosts.' }]} /></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-panel"><h2 className="m-0 text-panel-title font-semibold" id="gallery-panel">Panel</h2><h3 className="m-0 text-panel-title font-semibold">PanelSection</h3><div className="w-full max-w-panel"><Panel title="Studio" side="right" onCollapse={() => setCollapsed(true)} collapsed={collapsed} onExpand={() => setCollapsed(false)} rail={[{ icon: 'play', label: 'Audio' }, { icon: 'trash', label: 'Trash' }]}>
      <PanelSection title="Sources"><p>Sources used by this Notebook.</p></PanelSection><PanelSection title="Artifacts"><p>Artifacts you create appear here.</p></PanelSection>
    </Panel></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-resizable-split"><h2 className="m-0 text-panel-title font-semibold" id="gallery-resizable-split">ResizableSplit</h2><div className="h-96 w-full max-w-panel"><Panel title="Sources"><ResizableSplit storageKey="gallery-sources-chats" top={<PanelSection title="Sources"><p className="m-0 text-meta text-ink-muted">Sources in this Notebook.</p></PanelSection>} bottom={<PanelSection title="Chats"><p className="m-0 text-meta text-ink-muted">Chats in this Notebook.</p></PanelSection>} /></Panel></div></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-composer"><h2 className="m-0 text-panel-title font-semibold" id="gallery-composer">Composer</h2><div className="flex w-full max-w-measure flex-col gap-4"><Composer meta="3 sources" /><Composer value="What are the main findings?" onChange={() => {}} meta="3 sources" /></div></section>
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-chat-message"><h2 className="m-0 text-panel-title font-semibold" id="gallery-chat-message">ChatMessage and CitationChip</h2>
      <ChatMessage role="question" text="What helps people remember what they learn?" />
      <CitationChip citation={{ n: 2, sourceTitle: 'My synthesis', quote: 'Revisiting ideas helps me remember.', page: 'Document 1', yourNote: true }} onOpen={() => {}} />
      <ChatMessage role="answer" state="waiting" />
      <ChatMessage role="answer" state="steps" steps={[{ label: 'Finding passages', status: 'done' }, { label: 'Writing', status: 'running' }, { label: 'Checking 12 claims', status: 'pending' }]} />
      <ChatMessage role="answer" state="done" units={galleryUnits} onOpen={() => {}} actions={<Menu label="Save to note" trigger={<Button variant="ghost" size="sm" icon="note">Save to note</Button>} items={[
        { label: 'New note', onSelect: () => showToast({ message: 'Saved to Research findings' }) },
        { type: 'separator' },
        { type: 'header', label: 'Add to a note' },
        { label: 'Research findings', onSelect: () => showToast({ message: 'Saved to Research findings' }) },
      ]} />} />
      <ChatMessage role="answer" state="done" units={[{ text: 'Spaced practice improves long-term recall.' }]} removed={galleryRemoved} />
      <ChatMessage role="answer" state="done" units={[{ text: 'Spaced practice improves long-term recall.' }]} removed={galleryRemoved} defaultRemovedOpen />
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-source-viewer"><h2 className="m-0 text-panel-title font-semibold" id="gallery-source-viewer">SourceViewer</h2>
      <div className="h-96 overflow-hidden rounded-lg border border-line"><SourceViewer title="Wearable sensor survey" kind="pdf" file={goldenPdfUrl} page={1} quote="We also identify key challenges, including data quality, computational requirements, interpretability, and privacy concerns." onBack={() => {}} /></div>
      <div className="h-96 overflow-hidden rounded-lg border border-line"><SourceViewer title="Extracted source text" kind="text" page={1} quote="We also identify key challenges, including data quality, computational requirements, interpretability, and privacy concerns." onBack={() => {}} blocks={[
        { location: 'Page 1', text: 'We also identify key challenges, including data quality, computational requirements, interpretability, and privacy concerns.' },
        { location: 'Page 2', text: 'Common types of wearable sensors include accelerometers, gyroscopes, heart rate monitors, electrocardiograms (ECG), and photoplethysmography (PPG) sensors [5,6].' },
      ]} /></div>
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-list-row"><h2 className="m-0 text-panel-title font-semibold" id="gallery-list-row">ListRow</h2><List>
      <ListRow title="Cognitive science" meta="Updated today · 12 sources" leading={<span className="grid size-12 shrink-0 place-items-center rounded-md bg-surface-2 font-semibold text-ink-muted" aria-hidden="true">C</span>} trailing={<Menu label="More options for Cognitive science" triggerIcon="more" triggerContext="Cognitive science" align="end" items={[{ label: 'Open Notebook', icon: 'chevron-right' }, { label: 'Edit', icon: 'edit' }, { type: 'separator' }, { label: 'Delete', icon: 'trash', danger: true, onSelect: () => setDeleteOpen(true) }]} />} />
      <ListRow title="Language and learning" meta="Updated yesterday · 8 sources" leading={<span className="grid size-12 shrink-0 place-items-center rounded-md bg-surface-2 font-semibold text-ink-muted" aria-hidden="true">L</span>} trailing={<Menu label="More options for Language and learning" triggerIcon="more" triggerContext="Language and learning" align="end" items={[{ label: 'Open Notebook', icon: 'chevron-right' }, { label: 'Edit', icon: 'edit' }, { type: 'separator' }, { label: 'Delete', icon: 'trash', danger: true, onSelect: () => setDeleteOpen(true) }]} />} />
    </List><Button variant="danger" onClick={() => setDeleteOpen(true)}>Delete role</Button></section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-voice-host-row"><h2 className="m-0 text-panel-title font-semibold" id="gallery-voice-host-row">VoiceRow and HostRow</h2>
      <List>{galleryVoices.map(voice => <VoiceRow key={voice.id} voice={voice} playing={playingVoice === voice.id} onTogglePreview={() => setPlayingVoice(current => current === voice.id ? null : voice.id)} />)}</List>
      <List>
        <HostRow index={1} voices={galleryVoices.map(voice => ({ ...voice, ...(voice.id === 'theo' ? { usedBy: 2 } : {}) }))} voiceId="maya" onVoiceChange={() => {}} roles={galleryRoles} roleId="lead" onRoleChange={() => {}} previewingId={playingVoice} onTogglePreview={id => setPlayingVoice(current => current === id ? null : id)} actions={[{ label: 'Reset to default', onSelect: () => {} }]} />
        <HostRow index={2} voices={galleryVoices} voiceId="theo" onVoiceChange={() => {}} roles={galleryRoles} roleId="curious" onRoleChange={() => {}} previewingId={playingVoice} onTogglePreview={id => setPlayingVoice(current => current === id ? null : id)} />
      </List>
      <div className="w-full max-w-panel"><List><HostRow index={3} voices={galleryVoices} voiceId="jess" onVoiceChange={() => {}} roles={galleryRoles} roleId="lead" onRoleChange={() => {}} previewingId={playingVoice} onTogglePreview={id => setPlayingVoice(current => current === id ? null : id)} /></List></div>
    </section>
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-podcast-components"><h2 className="m-0 text-panel-title font-semibold" id="gallery-podcast-components">PodcastPlayer, TranscriptLine and VerificationReport</h2>
      <PodcastPlayer src={galleryAudio} title="Learning and memory" />
      <VideoPlayer src="citadex-media://gallery-video" title="Video: Learning and memory" chapters={[{ time: 0, title: 'Introduction' }]} format="landscape" />
      <ol className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Podcast transcript">
        <TranscriptLine host="Maya" units={galleryUnits} start={0} active onSeek={() => {}} />
        <TranscriptLine host="Theo" units={[{ text: 'The evidence also points to a practical limit.' }]} start={12} active={false} onSeek={() => {}} />
      </ol>
      <ol className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Video transcript">
        <TranscriptChapter title="Introduction" />
        <TranscriptLine host="Presenter" units={[{ text: 'Welcome to the video.' }]} start={1} active={false} onSeek={() => {}} />
      </ol>
      <VerificationReport counts={galleryVerificationCounts} items={galleryVerificationItems} />
      <VerificationReport counts={{ units: 1, factual: 0, connective: 1, citations: 0, passed: 0, repaired: 0, cut: 0 }} items={[]} checked={false} />
    </section>
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-setup-check"><h2 className="m-0 text-panel-title font-semibold" id="gallery-setup-check">SetupCheck</h2><List>
      <SetupCheck title="Graphics card" status="waiting" detail="Waits for Model files" />
      <SetupCheck title="Model files" status="running" detail="Checking 7 of 12 files" />
      <SetupCheck title="Audio engine" status="passed" detail="Ready" />
      <SetupCheck title="Speech recognition" status="failed" detail="Engine not found" fix="Choose the folder that contains the audio engine." action={{ label: 'Choose folder', onClick: () => {} }} />
    </List></section>
    <Dialog size="sm" open={deleteOpen} alert title="Delete role?" onClose={() => setDeleteOpen(false)} footer={<><Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button><Button variant="danger" onClick={() => setDeleteOpen(false)}>Delete role</Button></>}><p>This removes the Role from your Settings.</p></Dialog>
  </main>
}

function NoteGallery() {
  const [emptyTitle, setEmptyTitle] = useState('')
  const [researchTitle, setResearchTitle] = useState('Learning reflections')
  const { showToast } = useToast()
  return <>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-note-editor">
      <h2 id="gallery-note-editor" className="m-0 text-panel-title font-semibold">NoteEditor</h2>
      <NoteEditor markdown="" title={emptyTitle} onTitleChange={setEmptyTitle} onSave={() => {}} renderCitation={() => null} />
      <NoteEditor markdown={'# Research findings\n\n## Next steps\n\n- Read the Source\n- Compare results\n\n1. Revisit the findings\n2. Write a reflection\n\n## Saved answer\n\nSpaced practice improves long-term recall. [[cite:learning-p5]]\n\n> Revisit ideas over time.\n\n[Read the Source](https://example.com/study)\n\nEnergy is $E=mc^2$.\n\n$$\n\\frac{a}{b}\n$$'} title={researchTitle} onTitleChange={setResearchTitle} onSave={() => {}} renderCitation={id => id === galleryCitation.id ? <CitationChip citation={galleryCitation} onOpen={() => showToast({ message: 'Opened Learning and memory from Note' })} /> : null} />
    </section>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-equation">
      <h2 id="gallery-equation" className="m-0 text-panel-title font-semibold">Equation</h2>
      <p className="m-0 text-body-lg">Inline maths: <Equation latex="E=mc^2" display="inline" /></p>
      <MathText text={'Plain Source text with $E=mc^2$ and \\(a+b\\).'} />
      <MathText text={'$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$'} />
      <MathText text={'Equation (page 4): \\frac{a}{b}'} />
      <MathText text={'Cost is $5.'} />
      <Equation latex={'\\notACommand{'} display="inline" />
    </section>
  </>
}

const galleryDetails: BibDetails = {
  type: 'article', authors: [{ given: 'Maya', family: 'Ng' }, { given: 'Ravi', family: 'Patel' }],
  year: '2024', venue: 'Learning journal', volume: '12', issue: '3', pages: '10–18',
  doi: '10.1234/learning', url: 'https://example.com/study', citationKey: 'ng2024learning',
}
const emptyDetails: BibDetails = { type: 'other', authors: [], year: '', venue: '', volume: '', issue: '', pages: '', doi: '', url: '', citationKey: '' }
const galleryOlder: ComparedSource = { title: 'Learning and memory', details: galleryDetails, notebooks: ['Learning', 'Methods', 'Reading'], added: new Date(2026, 2, 18) }
const galleryNewer: ComparedSource = { title: 'Learning and memory: revised study', details: { ...galleryDetails, year: '2025', pages: '10–24' }, notebooks: [], added: new Date(2026, 2, 19) }

function BibliographicGallery() {
  const [detailsExample, setDetailsExample] = useState<'populated' | 'empty' | null>(null)
  const [draft, setDraft] = useState(galleryDetails)
  const [comparison, setComparison] = useState<'differences' | 'matching values' | 'empty values' | null>(null)
  const { showToast } = useToast()
  const closeComparison = (message: string) => { setComparison(null); showToast({ message }) }
  const older = comparison === 'empty values' ? { ...galleryOlder, details: emptyDetails, notebooks: [] } : galleryOlder
  const newer = comparison === 'differences' ? galleryNewer : older
  return <>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-details-fields">
      <h2 id="gallery-details-fields" className="m-0 text-panel-title font-semibold">DetailsFields</h2>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { setDraft(galleryDetails); setDetailsExample('populated') }}>Edit populated details</Button>
        <Button onClick={() => { setDraft(emptyDetails); setDetailsExample('empty') }}>Edit empty details</Button>
      </div>
    </section>
    <section className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface-1 p-4" aria-labelledby="gallery-duplicate-compare">
      <h2 id="gallery-duplicate-compare" className="m-0 text-panel-title font-semibold">DuplicateCompare</h2>
      <div className="flex flex-wrap gap-2">
        {(['differences', 'matching values', 'empty values'] as const).map(example => <Button key={example} onClick={() => setComparison(example)}>Compare {example}</Button>)}
      </div>
    </section>
    <Dialog size="lg" open={detailsExample !== null} title="Bibliographic details" onClose={() => setDetailsExample(null)} footer={<>
      <Button variant="ghost" onClick={() => setDetailsExample(null)}>Cancel</Button>
      <Button variant="primary" onClick={() => { setDetailsExample(null); showToast({ message: 'Saved Bibliographic details' }) }}>Save details</Button>
    </>}>
      <DetailsFields key={detailsExample} value={draft} onChange={setDraft} origins={detailsExample === 'populated' ? { type: 'pdf', year: 'bibtex', venue: 'ai', citationKey: 'user' } : undefined} aiPage={{ venue: 2 }} />
    </Dialog>
    <DuplicateCompare open={comparison !== null} older={older} newer={newer} onClose={() => setComparison(null)} onKeepBoth={() => closeComparison('Kept both Sources')} onReplace={() => closeComparison('Replaced the older Source')} />
  </>
}

