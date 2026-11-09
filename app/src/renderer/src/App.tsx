import { lazy, Suspense, useEffect, useState } from 'react'
import { IconButton } from './components/IconButton'
import { Settings } from './Settings'
import { TooltipProvider } from './components/ui/tooltip'

const Gallery = import.meta.env.DEV
  ? lazy(() => import('./components/Gallery').then(module => ({ default: module.Gallery })))
  : null

export function App() {
  const [view, setView] = useState<'main' | 'settings'>('main')
  const [settingValue, setSettingValue] = useState('Checking…')

  useEffect(() => {
    if (!import.meta.env.DEV) return
    let active = true
    async function checkSetting() {
      try {
        await window.citadex.settings.set('dev.bridgeCheck', 'Connected')
        const value = await window.citadex.settings.get('dev.bridgeCheck')
        if (active) setSettingValue(value ?? 'Not set')
      } catch {
        if (active) setSettingValue('Could not read setting')
      }
    }
    void checkSetting()
    return () => { active = false }
  }, [])

  if (import.meta.env.DEV && Gallery && window.location.search === '?view=gallery') return <TooltipProvider><Suspense fallback={null}><Gallery /></Suspense></TooltipProvider>
  if (view === 'settings') return <TooltipProvider><Settings onBack={() => setView('main')} /></TooltipProvider>

  return (
    <TooltipProvider>
    <main className="mx-auto w-full max-w-content-max px-6 py-6 max-compact:px-4">
      <header className="mb-6 flex items-center gap-4">
        <h1 className="cx-text-page-title m-0 min-w-0 flex-1 wrap-anywhere">Citadex Notebook</h1>
        <IconButton className="-mr-2" icon="settings" label="Settings" onClick={() => setView('settings')} />
      </header>
      {import.meta.env.DEV && <p className="cx-text-meta">Setting check · {settingValue}</p>}
    </main>
    </TooltipProvider>
  )
}
