import { lazy, Suspense, useEffect, useState } from 'react'
import type { Notebook } from '../../shared/citadex'
import { Home } from './Home'
import { NotebookScreen } from './Notebook'
import { Settings } from './Settings'
import { Trash } from './Trash'
import { Setup } from './Setup'
import { TooltipProvider } from './components/ui/tooltip'

const Gallery = import.meta.env.DEV
  ? lazy(() => import('./components/Gallery').then(module => ({ default: module.Gallery })))
  : null

export function App() {
  const [view, setView] = useState<'setup' | 'home' | 'settings' | 'notebook' | 'trash'>('home')
  const [notebook, setNotebook] = useState<Notebook>()
  const [setupFromSettings, setSetupFromSettings] = useState(false)

  useEffect(() => {
    let active = true
    void window.citadex.settings.get('setup.completedAt').then(completedAt => {
      if (active) setView(completedAt ? 'home' : 'setup')
    }).catch(() => { if (active) setView('setup') })
    return () => { active = false }
  }, [])

  if (import.meta.env.DEV && Gallery && window.location.search === '?view=gallery') return <TooltipProvider><Suspense fallback={null}><Gallery /></Suspense></TooltipProvider>
  if (view === 'setup') return <TooltipProvider><Setup onComplete={() => { setSetupFromSettings(false); setView('home') }} onBack={setupFromSettings ? () => { setSetupFromSettings(false); setView('settings') } : undefined} /></TooltipProvider>
  if (view === 'settings') return <TooltipProvider><Settings onBack={() => setView('home')} onRunSetup={() => { setSetupFromSettings(true); setView('setup') }} /></TooltipProvider>
  if (view === 'trash') return <TooltipProvider><Trash onBack={() => setView('home')} /></TooltipProvider>
  if (view === 'notebook' && notebook) return <TooltipProvider><NotebookScreen notebook={notebook} onRename={setNotebook} onBack={() => setView('home')} onDelete={() => setView('home')} /></TooltipProvider>

  return (
    <TooltipProvider>
      <Home onSettings={() => setView('settings')} onTrash={() => setView('trash')} onOpen={(opened) => { setNotebook(opened); setView('notebook') }} />
    </TooltipProvider>
  )
}
