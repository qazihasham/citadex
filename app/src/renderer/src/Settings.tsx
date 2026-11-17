import { useEffect, useState } from 'react'
import type { DefaultLineUp, HostCount, HostCountOption, IllustrationModelProgress, Role, RoleUsage, TagKind, TagWithUsage, Voice } from '../../shared/citadex'
import { Button, Dialog, HostRow, IconButton, List, ListRow, Menu, Progress, QueueButton, SegmentedControl, Switch, Tabs, TextField } from './components'
import { useVoicePreview } from './useVoicePreview'
import { SettingsArtifactThemes } from './SettingsArtifactThemes'
import { SettingsVideo } from './SettingsVideo'
import { SettingsSlides } from './SettingsSlides'

function groupRoleUsage(usage: RoleUsage[]): { slots: number[]; roleName: string }[] {
  const groups = new Map<string, number[]>()
  usage.forEach(({ slot, fallbackRole }) => {
    const slots = groups.get(fallbackRole.name) ?? []
    slots.push(slot)
    groups.set(fallbackRole.name, slots)
  })
  return [...groups].map(([roleName, slots]) => ({ roleName, slots }))
}

export function Settings({ onBack, onRunSetup }: { onBack: () => void; onRunSetup?: () => void }) {
  const preview = useVoicePreview()
  const [activeTab, setActiveTab] = useState('general')
  const [roles, setRoles] = useState<Role[]>([])
  const [voices, setVoices] = useState<Voice[]>([])
  const [defaultLineUp, setDefaultLineUp] = useState<DefaultLineUp>()
  const [hostCountOptions, setHostCountOptions] = useState<HostCountOption[]>([])
  const [lineUpError, setLineUpError] = useState<string>()
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string>()
  const [editing, setEditing] = useState<Role | 'new' | null>(null)
  const [name, setName] = useState('')
  const [instructions, setInstructions] = useState('')
  const [saving, setSaving] = useState(false)
  const [nameError, setNameError] = useState<string>()
  const [saveError, setSaveError] = useState<string>()
  const [deleting, setDeleting] = useState<{ role: Role; usage: RoleUsage[] } | null>(null)
  const [restoringAll, setRestoringAll] = useState(false)
  const [actionError, setActionError] = useState<string>()
  const [sourceTags, setSourceTags] = useState<TagWithUsage[]>([])
  const [notebookTags, setNotebookTags] = useState<TagWithUsage[]>([])
  const [notebookTagsLoaded, setNotebookTagsLoaded] = useState(false)
  const [notebookTagsError, setNotebookTagsError] = useState<string>()
  const [tagsLoaded, setTagsLoaded] = useState(false)
  const [tagsError, setTagsError] = useState<string>()
  const [tagToRename, setTagToRename] = useState<TagWithUsage & { kind: TagKind }>()
  const [tagName, setTagName] = useState('')
  const [tagNameError, setTagNameError] = useState<string>()
  const [savingTag, setSavingTag] = useState(false)
  const [tagToDelete, setTagToDelete] = useState<TagWithUsage & { kind: TagKind }>()
  const [tagDeleteError, setTagDeleteError] = useState<string>()
  const [askAboutOrphans, setAskAboutOrphans] = useState(true)
  const [libraryLoaded, setLibraryLoaded] = useState(false)
  const [librarySaving, setLibrarySaving] = useState(false)
  const [libraryError, setLibraryError] = useState<string>()
  const [autoEnrichment, setAutoEnrichment] = useState(true)
  const [enrichmentLoaded, setEnrichmentLoaded] = useState(false)
  const [groundingEnabled, setGroundingEnabled] = useState(false)
  const [groundingLoaded, setGroundingLoaded] = useState(false)
  const [groundingSaving, setGroundingSaving] = useState(false)
  const [groundingError, setGroundingError] = useState<string>()
  const [illustrationModel, setIllustrationModel] = useState<'flux2-klein' | 'z-image-turbo'>('flux2-klein')
  const [zImageAvailable, setZImageAvailable] = useState(false)
  const [illustrationModelLoaded, setIllustrationModelLoaded] = useState(false)
  const [modelDownloadActive, setModelDownloadActive] = useState(false)
  const [modelDownloadProgress, setModelDownloadProgress] = useState<IllustrationModelProgress>()
  const [modelDownloadError, setModelDownloadError] = useState<string>()

  useEffect(() => {
    let active = true
    const unsubscribeModelProgress = window.citadex.illustrationModels.onProgress(progress => {
      if (active) setModelDownloadProgress(progress)
    })
    void Promise.all([window.citadex.settings.get('illustration.model'), window.citadex.illustrationModels.zImageAvailable()]).then(([model, available]) => {
      if (!active) return
      const selected = model === 'z-image-turbo' && available ? 'z-image-turbo' : 'flux2-klein'
      setIllustrationModel(selected)
      setZImageAvailable(available)
      setIllustrationModelLoaded(true)
    }).catch(() => { if (active) setModelDownloadError('Could not load Illustration model settings. Try again.') })
    void window.citadex.settings.get('library.askAboutOrphans').then(value => {
      if (active) { setAskAboutOrphans(value !== 'false'); setLibraryLoaded(true) }
    }).catch(() => { if (active) setLibraryError('Could not load Library settings. Go Back and open Settings to try again.') })
    void window.citadex.settings.get('enrichment.auto').then(value => {
      if (active) { setAutoEnrichment(value !== '0'); setEnrichmentLoaded(true) }
    }).catch(() => { if (active) setLibraryError('Could not load Library settings. Go Back and open Settings to try again.') })
    void window.citadex.settings.get('grounding.enabled').then(value => {
      if (active) { setGroundingEnabled(value === '1'); setGroundingLoaded(true) }
    }).catch(() => { if (active) setGroundingError('Could not load Grounding settings. Go Back and open Settings to try again.') })
    void window.citadex.tags.list('notebook').then(tags => {
      if (active) { setNotebookTags(tags); setNotebookTagsLoaded(true) }
    }).catch(() => { if (active) setNotebookTagsError('Could not load Notebook tags. Go Back and open Settings to try again.') })
    void window.citadex.tags.list('source').then(tags => {
      if (active) { setSourceTags(tags); setTagsLoaded(true) }
    }).catch(() => { if (active) setTagsError('Could not load Source tags. Go Back and open Settings to try again.') })
    void Promise.all([window.citadex.voices.list(), window.citadex.lineUp.getDefault(), window.citadex.lineUp.hostCountOptions()]).then(([voices, lineUp, options]) => {
      if (active) { setVoices(voices); setDefaultLineUp(lineUp); setHostCountOptions(options) }
    }).catch(() => {
      if (active) setLineUpError('Could not load the Default Line-up. Go Back and open Settings to try again.')
    })
    void window.citadex.roles.list().then((value) => {
      if (active) { setRoles(value); setLoaded(true) }
    }).catch(() => {
      if (active) setLoadError('Could not load Roles. Go Back and open Settings to try again.')
    })
    return () => { active = false; unsubscribeModelProgress() }
  }, [])

  async function chooseIllustrationModel(model: string) {
    if (model !== 'flux2-klein' && model !== 'z-image-turbo') return
    setModelDownloadError(undefined)
    try {
      await window.citadex.illustrationModels.select(model)
      setIllustrationModel(model)
    } catch { setModelDownloadError('Could not change the Illustration model. Try again.') }
  }

  async function downloadZImage() {
    setModelDownloadError(undefined)
    setModelDownloadProgress(undefined)
    setModelDownloadActive(true)
    try {
      await window.citadex.illustrationModels.downloadZImage()
      setZImageAvailable(await window.citadex.illustrationModels.zImageAvailable())
    } catch { setModelDownloadError('Could not download Z-Image Turbo. Try again; the download can resume.') }
    finally { setModelDownloadActive(false) }
  }

  async function cancelZImageDownload() {
    try { await window.citadex.illustrationModels.cancelDownload() }
    catch { setModelDownloadError('Could not cancel the download. Try again.') }
    finally { setModelDownloadActive(false) }
  }

  async function deleteZImage() {
    setModelDownloadError(undefined)
    try {
      await window.citadex.illustrationModels.deleteZImage()
      setZImageAvailable(false)
      setIllustrationModel('flux2-klein')
    } catch { setModelDownloadError('Could not delete Z-Image Turbo. Try again.') }
  }

  async function changeAskAboutOrphans(checked: boolean) {
    if (librarySaving) return
    setLibrarySaving(true)
    setLibraryError(undefined)
    try {
      await window.citadex.settings.set('library.askAboutOrphans', String(checked))
      setAskAboutOrphans(checked)
    } catch { setLibraryError('Could not save Library settings. Try again.') }
    finally { setLibrarySaving(false) }
  }

  async function changeAutoEnrichment(checked: boolean) {
    if (librarySaving) return
    setLibrarySaving(true)
    setLibraryError(undefined)
    try {
      await window.citadex.settings.set('enrichment.auto', checked ? '1' : '0')
      setAutoEnrichment(checked)
    } catch { setLibraryError('Could not save Library settings. Try again.') }
    finally { setLibrarySaving(false) }
  }

  async function changeGrounding(checked: boolean) {
    if (groundingSaving) return
    setGroundingSaving(true)
    setGroundingError(undefined)
    try {
      await window.citadex.settings.set('grounding.enabled', checked ? '1' : '0')
      setGroundingEnabled(checked)
    } catch { setGroundingError('Could not save Grounding settings. Try again.') }
    finally { setGroundingSaving(false) }
  }

  async function saveLineUp(change: () => Promise<void>) {
    setLineUpError(undefined)
    try {
      await change()
      setDefaultLineUp(await window.citadex.lineUp.getDefault())
    } catch {
      setLineUpError('Could not save the Default Line-up. Try again.')
    }
  }

  async function saveRole() {
    if (!editing) return
    if (!name.trim()) { setNameError('Enter a Role name'); return }
    setNameError(undefined)
    setSaveError(undefined)
    setSaving(true)
    try {
      const role = editing === 'new'
        ? await window.citadex.roles.add({ name, instructions })
        : await window.citadex.roles.update(editing.id, { name, instructions })
      setRoles((current) => editing === 'new' ? [...current, role] : current.map((item) => item.id === role.id ? role : item))
      setEditing(null)
    } catch {
      setSaveError('Could not save the Role. Try again.')
    } finally {
      setSaving(false)
    }
  }

  async function restoreRoleDefault(role: Role) {
    setActionError(undefined)
    try {
      const restored = await window.citadex.roles.restoreDefault(role.id)
      setRoles((current) => current.map((item) => item.id === restored.id ? restored : item))
    } catch {
      setActionError('Could not restore the Role. Try again.')
    }
  }

  async function deleteRole() {
    if (!deleting) return
    setActionError(undefined)
    try {
      await window.citadex.roles.delete(deleting.role.id)
      const [lineUp, updatedRoles] = await Promise.all([window.citadex.lineUp.getDefault(), window.citadex.roles.list()])
      setDefaultLineUp(lineUp)
      setRoles(updatedRoles)
      setDeleting(null)
    } catch (error) {
      setActionError(error instanceof Error && error.message.includes('Keep at least one Role: Hosts need one.')
        ? error.message
        : 'Could not delete the Role. Try again.')
    }
  }

  async function prepareRoleDelete(role: Role) {
    setActionError(undefined)
    try {
      const usage = await window.citadex.roles.usage(role.id)
      setDeleting({ role, usage })
    } catch (error) {
      setActionError(error instanceof Error && error.message.includes('Keep at least one Role: Hosts need one.')
        ? error.message
        : 'Could not check which Hosts use the Role. Try again.')
    }
  }

  async function restoreAllDefaults() {
    setActionError(undefined)
    try {
      await window.citadex.roles.restoreAll()
      setRoles(await window.citadex.roles.list())
      setRestoringAll(false)
    } catch {
      setActionError('Could not restore defaults. Try again.')
    }
  }

  function editRole(role: Role) {
    setSaveError(undefined)
    setNameError(undefined)
    setName(role.name)
    setInstructions(role.instructions)
    setEditing(role)
  }

  async function renameTag() {
    if (!tagToRename) return
    if (!tagName.trim()) { setTagNameError('Enter a tag name'); return }
    setTagNameError(undefined)
    setSavingTag(true)
    try {
      const renamed = await window.citadex.tags.rename(tagToRename.id, tagName.trim())
      const update = tagToRename.kind === 'notebook' ? setNotebookTags : setSourceTags
      update(tags => tags.map(tag => tag.id === renamed.id ? { ...tag, ...renamed } : tag).sort((a, b) => a.name.localeCompare(b.name)))
      setTagToRename(undefined)
    } catch (error) {
      setTagNameError(error instanceof Error && error.message.includes('A tag with that name already exists')
        ? 'A tag with that name already exists' : 'Could not rename the tag. Try again.')
    } finally { setSavingTag(false) }
  }

  async function prepareTagDelete(tag: TagWithUsage, kind: TagKind) {
    const setError = kind === 'notebook' ? setNotebookTagsError : setTagsError
    setError(undefined)
    setTagDeleteError(undefined)
    try { setTagToDelete({ ...tag, kind, usageCount: await window.citadex.tags.usage(tag.id) }) }
    catch { setError(`Could not check which ${kind === 'notebook' ? 'Notebooks' : 'Sources'} use the tag. Try again.`) }
  }

  async function deleteTag() {
    if (!tagToDelete) return
    setTagDeleteError(undefined)
    setSavingTag(true)
    try {
      await window.citadex.tags.delete(tagToDelete.id)
      const update = tagToDelete.kind === 'notebook' ? setNotebookTags : setSourceTags
      update(tags => tags.filter(tag => tag.id !== tagToDelete.id))
      setTagToDelete(undefined)
    } catch { setTagDeleteError('Could not delete the tag. Try again.') }
    finally { setSavingTag(false) }
  }

  const visibleHosts = defaultLineUp?.hosts.slice(0, defaultLineUp.effectiveHostCount) ?? []
  const hostCountHint = hostCountOptions.find((option) => !option.allowed)?.reason

  return <main className="mx-auto w-full max-w-content-max px-6 py-6 max-compact:px-4" data-area="settings">
    <header className="mb-6 flex items-center gap-4">
      <IconButton className="-ml-2" icon="arrow-left" label="Back" onClick={onBack} />
      <h1 className="cx-text-page-title m-0 min-w-0 flex-1 wrap-anywhere">Settings</h1>
      <QueueButton />
    </header>
    <div className="mb-8">
      <Tabs label="Settings" value={activeTab} onChange={setActiveTab} items={[
        { value: 'general', label: 'General' },
        { value: 'voices', label: 'Voices' },
        { value: 'video', label: 'Video' },
        { value: 'slides', label: 'Slides' },
        { value: 'artifact-themes', label: 'Artifact themes' },
      ]} />
    </div>
    {activeTab === 'general' && <>
    <section className="mb-8 flex min-w-0 flex-col gap-4" aria-labelledby="illustration-model-title">
      <h2 className="cx-text-sheet-title m-0" id="illustration-model-title">Illustration model</h2>
      <SegmentedControl label="Illustration model" value={illustrationModel} onChange={value => void chooseIllustrationModel(value)} options={[
        { value: 'flux2-klein', label: 'FLUX.2 klein (Default)' },
        { value: 'z-image-turbo', label: 'Z-Image Turbo', disabled: !zImageAvailable, disabledReason: 'Download Z-Image Turbo before choosing it.' },
      ]} />
      <div className="flex flex-wrap items-center gap-2">
        {!zImageAvailable && !modelDownloadActive && <Button disabled={!illustrationModelLoaded} onClick={() => void downloadZImage()}>Download Z-Image Turbo</Button>}
        {modelDownloadActive && <Button variant="ghost" onClick={() => void cancelZImageDownload()}>Cancel download</Button>}
        {zImageAvailable && !modelDownloadActive && <Button variant="ghost" onClick={() => void deleteZImage()}>Delete Z-Image Turbo</Button>}
      </div>
      {modelDownloadActive && modelDownloadProgress && <Progress label="Z-Image Turbo download progress" value={modelDownloadProgress.receivedBytes} max={modelDownloadProgress.totalBytes} />}
      {modelDownloadError && <p className="m-0 text-meta text-danger" role="alert">{modelDownloadError}</p>}
    </section>
    <section className="mb-8 flex flex-wrap items-center justify-between gap-4" aria-labelledby="setup-title">
      <div><h2 className="cx-text-sheet-title m-0" id="setup-title">Setup</h2><p className="m-0 mt-2 text-meta text-ink-subtle">Check your folders, computer and local models again.</p></div>
      <Button variant="tonal" onClick={onRunSetup}>Run Setup again</Button>
    </section>
    <section className="mt-8 flex min-w-0 flex-col gap-6" aria-labelledby="tags-title">
      <h2 className="cx-text-sheet-title m-0" id="tags-title">Tags</h2>
      <section className="flex min-w-0 flex-col gap-4" aria-labelledby="source-tags-title">
        <h3 className="m-0 text-panel-title font-semibold" id="source-tags-title">Source tags</h3>
        {tagsError && <p className="cx-text-meta" role="alert">{tagsError}</p>}
        {!tagsLoaded && !tagsError && <p className="cx-text-meta">Loading Source tags</p>}
        {tagsLoaded && (sourceTags.length ? <List>{sourceTags.map(tag => <ListRow key={tag.id} title={tag.name} meta={`Used by ${tag.usageCount} ${tag.usageCount === 1 ? 'Source' : 'Sources'}`} trailing={<Menu label={`More options for ${tag.name}`} triggerIcon="more" triggerContext={tag.name} align="end" items={[
          { label: 'Rename', onSelect: () => { setTagToRename({ ...tag, kind: 'source' }); setTagName(tag.name); setTagNameError(undefined) } },
          { type: 'separator' },
          { label: 'Delete', danger: true, onSelect: () => void prepareTagDelete(tag, 'source') },
        ]} />} />)}</List> : <p className="cx-text-meta">No Source tags yet.</p>)}
      </section>
      <section className="flex min-w-0 flex-col gap-4" aria-labelledby="notebook-tags-title">
        <h3 className="m-0 text-panel-title font-semibold" id="notebook-tags-title">Notebook tags</h3>
        {notebookTagsError && <p className="cx-text-meta" role="alert">{notebookTagsError}</p>}
        {!notebookTagsLoaded && !notebookTagsError && <p className="cx-text-meta">Loading Notebook tags</p>}
        {notebookTagsLoaded && (notebookTags.length ? <List>{notebookTags.map(tag => <ListRow key={tag.id} title={tag.name} meta={`Used by ${tag.usageCount} ${tag.usageCount === 1 ? 'Notebook' : 'Notebooks'}`} trailing={<Menu label={`More options for ${tag.name}`} triggerIcon="more" triggerContext={tag.name} align="end" items={[
          { label: 'Rename', onSelect: () => { setTagToRename({ ...tag, kind: 'notebook' }); setTagName(tag.name); setTagNameError(undefined) } },
          { type: 'separator' },
          { label: 'Delete', danger: true, onSelect: () => void prepareTagDelete(tag, 'notebook') },
        ]} />} />)}</List> : <p className="cx-text-meta">No Notebook tags yet.</p>)}
      </section>
    </section>
    <section className="mt-8 flex min-w-0 flex-col gap-6" aria-labelledby="grounding-settings-title">
      <h2 className="cx-text-sheet-title m-0" id="grounding-settings-title">Grounding</h2>
      <Switch label="Check claims against Sources" description="Compares each claim with its cited passage and repairs or removes what isn't supported. Slower. Applies to new answers and Artifacts." checked={groundingEnabled} disabled={!groundingLoaded || groundingSaving} onChange={checked => void changeGrounding(checked)} />
      {groundingError && <p role="alert" className="m-0 text-meta text-danger">{groundingError}</p>}
    </section>
    <section className="mt-8 flex min-w-0 flex-col gap-6" aria-labelledby="library-settings-title">
      <h2 className="cx-text-sheet-title m-0" id="library-settings-title">Library</h2>
      <Switch label="Ask about Sources left in no Notebook" checked={askAboutOrphans} disabled={!libraryLoaded} onChange={checked => void changeAskAboutOrphans(checked)} />
      <Switch label="Enrich new Sources automatically" description="Finds equations, tables and figures in new PDFs. Runs only when Citadex is idle." checked={autoEnrichment} disabled={!enrichmentLoaded} onChange={checked => void changeAutoEnrichment(checked)} />
      {libraryError && <p role="alert" className="m-0 text-meta text-danger">{libraryError}</p>}
    </section>
    </>}
    {activeTab === 'voices' && <>
    <section className="flex flex-col items-stretch gap-6" aria-labelledby="line-up-title">
      <h2 className="cx-text-sheet-title m-0" id="line-up-title">Default Line-up</h2>
      {lineUpError && <p className="cx-text-meta" role="alert">{lineUpError}</p>}
      {preview.error && <p className="cx-text-meta" role="alert">{preview.error}</p>}
      {defaultLineUp && <>
        <fieldset className="m-0 flex min-w-0 flex-col gap-field-label-gap border-0 p-0">
          <legend className="group-label m-0 mb-field-label-gap">Hosts</legend>
          <SegmentedControl label="Number of Hosts" labelHidden value={String(defaultLineUp.effectiveHostCount)} onChange={(value) => {
            if (visibleHosts.some((host) => host.slot > Number(value) && preview.playing?.startsWith(`host-${host.slot}:`))) preview.stop()
            void saveLineUp(() => window.citadex.lineUp.setHostCount(Number(value) as HostCount))
          }} options={hostCountOptions.map(({ hosts, allowed, reason }) => ({
            value: String(hosts), label: String(hosts), disabled: !allowed, disabledReason: reason,
          }))} />
          {hostCountHint && <p className="cx-text-meta">{hostCountHint}</p>}
        </fieldset>
        <List role="presentation">{visibleHosts.map((host) => <HostRow key={host.slot}
          index={host.slot} voices={voices.map((voice) => ({ ...voice, usedBy: visibleHosts.find((other) => other.slot !== host.slot && other.voiceId === voice.id)?.slot }))}
          voiceId={host.voiceId} onVoiceChange={(voiceId) => {
            if (preview.playing?.startsWith(`host-${host.slot}:`)) preview.stop()
            void saveLineUp(() => window.citadex.lineUp.setHost(host.slot, { voiceId }))
          }}
          roles={roles} roleId={host.roleId} onRoleChange={(roleId) => void saveLineUp(() => window.citadex.lineUp.setHost(host.slot, { roleId }))}
          previewingId={voices.find((voice) => preview.playing === `host-${host.slot}:${voice.id}`)?.id ?? null} onTogglePreview={(id) => {
            const voice = voices.find((voice) => voice.id === id)
            const previewId = `host-${host.slot}:${id}`
            if (preview.playing === previewId) preview.stop()
            else if (voice) preview.toggle(previewId, voice.previewUrl)
          }} />)}</List>
      </>}
    </section>
    <section className="mt-8 flex flex-col items-stretch gap-6" aria-labelledby="roles-title">
      <h2 className="cx-text-sheet-title m-0" id="roles-title">Roles</h2>
      {loadError && <p className="cx-text-meta" role="alert">{loadError}</p>}
      {actionError && <p className="cx-text-meta" role="alert">{actionError}</p>}
      <List>{roles.map((role) => {
        return <ListRow key={role.id} title={role.name} meta={role.instructions.split(/\r?\n/)[0]}
          trailing={<Menu label={`More options for ${role.name}`} triggerIcon="more" triggerContext={role.name} align="end" items={[
            { label: 'Edit', onSelect: () => editRole(role) },
            ...(role.predefined ? [{ label: 'Restore default', disabled: role.matchesDefaults, onSelect: () => void restoreRoleDefault(role) }] : []),
            { type: 'separator' },
            { label: 'Delete', danger: true, onSelect: () => void prepareRoleDelete(role) },
          ]} />} />
      })}</List>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="tonal" disabled={!loaded} onClick={() => { setSaveError(undefined); setNameError(undefined); setName(''); setInstructions(''); setEditing('new') }}>Add role</Button>
        <Button variant="ghost" disabled={!loaded} onClick={() => { setActionError(undefined); setRestoringAll(true) }}>Restore all defaults</Button>
      </div>
    </section>
    </>}
    {activeTab === 'artifact-themes' && <SettingsArtifactThemes />}
    {activeTab === 'video' && <SettingsVideo />}
    {activeTab === 'slides' && <SettingsSlides />}
    {tagToRename && <Dialog size="sm" open title="Rename tag" onClose={savingTag ? undefined : () => setTagToRename(undefined)} footer={<>
      <Button variant="ghost" disabled={savingTag} onClick={() => setTagToRename(undefined)}>Cancel</Button>
      <Button variant="primary" loading={savingTag} onClick={() => void renameTag()}>Save tag</Button>
    </>}>
      <TextField data-autofocus label="Tag name" disabled={savingTag} error={tagNameError} value={tagName} onChange={event => setTagName(event.currentTarget.value)} />
    </Dialog>}
    {tagToDelete && <Dialog size="sm" open alert title="Delete tag" onClose={savingTag ? undefined : () => setTagToDelete(undefined)} footer={<>
      <Button data-autofocus variant="ghost" disabled={savingTag} onClick={() => setTagToDelete(undefined)}>Cancel</Button>
      <Button variant="danger" loading={savingTag} onClick={() => void deleteTag()}>Delete tag</Button>
    </>}>
      <p className="cx-text-body">{`Delete the tag “${tagToDelete.name}”? It's on ${tagToDelete.usageCount} ${tagToDelete.kind === 'notebook' ? (tagToDelete.usageCount === 1 ? 'Notebook' : 'Notebooks') : (tagToDelete.usageCount === 1 ? 'Source' : 'Sources')}. The ${tagToDelete.kind === 'notebook' ? 'Notebooks' : 'Sources'} stay; only the tag goes.`}</p>
      {tagDeleteError && <p className="cx-text-meta" role="alert">{tagDeleteError}</p>}
    </Dialog>}
    {editing && <Dialog size="md" open title={editing === 'new' ? 'Add role' : 'Edit role'} onClose={saving ? undefined : () => setEditing(null)} footer={<>
      <Button variant="ghost" disabled={saving} onClick={() => setEditing(null)}>Cancel</Button>
      <Button variant="primary" loading={saving} onClick={() => void saveRole()}>Save role</Button>
    </>}>
      <TextField label="Name" disabled={saving} error={nameError} value={name} onChange={(event) => setName(event.currentTarget.value)} />
      <TextField label="Instructions" disabled={saving} multiline recommendedLength={300} value={instructions} onChange={(event) => setInstructions(event.currentTarget.value)} />
      {saveError && <p className="cx-text-meta" role="alert">{saveError}</p>}
    </Dialog>}
    {deleting && <Dialog size="sm" open alert title={`Delete ${deleting.role.name}?`} onClose={() => setDeleting(null)} footer={<>
      <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
      <Button variant="danger" onClick={() => void deleteRole()}>Delete role</Button>
    </>}>
      {deleting.usage.length > 0 && <div className="cx-text-body">{groupRoleUsage(deleting.usage).map(({ slots, roleName }) => {
        const hosts = slots.length === 1 ? `Host ${slots[0]}` : `Hosts ${slots.slice(0, -1).join(', ')} and ${slots[slots.length - 1]}`
        return <p key={roleName}>{hosts} {slots.length === 1 ? 'uses' : 'use'} this Role and will switch to {roleName}.</p>
      })}</div>}
      {actionError && <p className="cx-text-meta" role="alert">{actionError}</p>}
      <p className="cx-text-body">{deleting.role.predefined ? 'You can bring it back with Restore all defaults.' : "This can't be undone."}</p>
    </Dialog>}
    {restoringAll && <Dialog size="sm" open alert title="Restore all defaults?" onClose={() => setRestoringAll(false)} footer={<>
      <Button variant="ghost" onClick={() => setRestoringAll(false)}>Cancel</Button>
      <Button variant="primary" onClick={() => void restoreAllDefaults()}>Restore defaults</Button>
    </>}>
      <p className="cx-text-body">The six Predefined Roles get their default names and instructions back, and any you deleted return. Your own Roles stay as they are.</p>
    </Dialog>}
  </main>
}
