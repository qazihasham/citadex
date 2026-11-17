import { lazy, Suspense, useEffect, useState } from 'react'
import type { Notebook } from '../../shared/citadex'
import { Home } from './Home'
import { NotebookScreen } from './Notebook'
import { Settings } from './Settings'
import { Trash } from './Trash'
import { Setup } from './Setup'
import { Button, Dialog, QueueControlProvider, ToastProvider } from './components'
import { TooltipProvider } from './components/ui/tooltip'
import { QueueSheet } from './QueueSheet'
import { QueueManager } from './QueueManager'
import { useQueue } from './useQueue'

const Gallery = import.meta.env.DEV
  ? lazy(() => import('./components/Gallery').then(module => ({ default: module.Gallery })))
  : null

function AppContent() {
  const [view, setView] = useState<'setup' | 'home' | 'settings' | 'notebook' | 'trash' | 'queue'>('home')
  const [notebook, setNotebook] = useState<Notebook>()
  const [openPodcastId, setOpenPodcastId] = useState<string>()
  const [setupFromSettings, setSetupFromSettings] = useState(false)
  const [closeJobTitle, setCloseJobTitle] = useState<string>()
  const queue = useQueue()

  useEffect(() => window.citadex.closeWarning.onRequest(title => setCloseJobTitle(title)), [])

  useEffect(() => {
    let active = true
    void window.citadex.settings.get('setup.completedAt').then(completedAt => {
      if (active) setView(completedAt ? 'home' : 'setup')
    }).catch(() => { if (active) setView('setup') })
    return () => { active = false }
  }, [])

  const openJob = async (job: import('../../shared/jobs').Job) => {
    const [openedNotebook, artifacts] = await Promise.all([window.citadex.workspace.open(job.notebookId), window.citadex.artifacts.list(job.notebookId)])
    setNotebook(openedNotebook)
    setOpenPodcastId(artifacts.find(artifact => artifact.title === job.title)?.id)
    setView('notebook')
  }

  const content = import.meta.env.DEV && Gallery && window.location.search === '?view=gallery'
    ? <Suspense fallback={null}><Gallery /></Suspense>
    : view === 'setup' ? <Setup onComplete={() => { setSetupFromSettings(false); setView('home') }} onBack={setupFromSettings ? () => { setSetupFromSettings(false); setView('settings') } : undefined} />
    : view === 'settings' ? <Settings onBack={() => setView('home')} onRunSetup={() => { setSetupFromSettings(true); setView('setup') }} />
    : view === 'trash' ? <Trash onBack={() => setView('home')} />
    : view === 'notebook' && notebook ? <NotebookScreen notebook={notebook} openPodcastId={openPodcastId} onRename={setNotebook} onBack={() => setView('home')} onDelete={() => setView('home')} />
    : view === 'queue' ? <QueueManager jobs={queue.jobs} paused={queue.paused} onPauseQueue={() => { void window.citadex.jobs.pauseQueue() }} onResumeQueue={() => { void window.citadex.jobs.resumeQueue() }} onDismissJob={queue.dismissJob} onOpenJob={job => { void openJob(job) }} onBack={() => setView('home')} />
    : <Home onSettings={() => setView('settings')} onTrash={() => setView('trash')} onOpen={(opened) => { setNotebook(opened); setView('notebook') }} />

  return <TooltipProvider><QueueControlProvider value={{ count: queue.count, open: queue.open, onToggle: () => queue.setOpen(!queue.open) }}>{content}</QueueControlProvider><QueueSheet jobs={queue.jobs} paused={queue.paused} open={queue.open} onOpenChange={queue.setOpen} onPauseQueue={() => { void window.citadex.jobs.pauseQueue() }} onResumeQueue={() => { void window.citadex.jobs.resumeQueue() }} onDismissJob={queue.dismissJob} onExpand={() => { queue.setOpen(false); setView('queue') }} onOpenJob={job => { void openJob(job) }} /><Dialog open={closeJobTitle !== undefined} alert size="sm" title={closeJobTitle ? `${closeJobTitle} is still being made` : 'A Job is still being made'} onClose={() => { window.citadex.closeWarning.resolve(false); setCloseJobTitle(undefined) }} footer={<><Button variant="danger" onClick={() => { window.citadex.closeWarning.resolve(true); setCloseJobTitle(undefined) }}>Close</Button><Button variant="ghost" onClick={() => { window.citadex.closeWarning.resolve(false); setCloseJobTitle(undefined) }}>Keep open</Button></>}><p className="m-0 text-body text-ink">{closeJobTitle} is still being made. Close anyway? It continues next time you open Citadex.</p></Dialog></TooltipProvider>
}

export function App() { return <ToastProvider><AppContent /></ToastProvider> }
