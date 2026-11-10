import { useEffect, useState } from 'react'
import type { SetupCheck, SetupPaths } from '../../shared/citadex'
import { Button, Dialog, IconButton, List, SetupCheck as SetupCheckRow, TextField } from './components'

const initialChecks: SetupCheck[] = [
  { title: 'Graphics card', status: 'waiting', detail: 'Waiting to check' },
  { title: 'Disk space', status: 'waiting', detail: 'Waiting to check' },
  { title: 'Model files', status: 'waiting', detail: 'Waiting to check' },
  { title: 'llama-server', status: 'waiting', detail: 'Waiting to check' },
  { title: 'audio.cpp', status: 'waiting', detail: 'Waiting to check' },
  { title: 'Docling', status: 'waiting', detail: 'Waiting to check' },
]

export function Setup({ onComplete, onBack }: { onComplete: () => void; onBack?: () => void }) {
  const [paths, setPaths] = useState<SetupPaths>()
  const [checks, setChecks] = useState(initialChecks)
  const [checking, setChecking] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    let active = true
    void window.citadex.setup.paths().then(async initial => {
      if (!active) return
      setPaths(initial)
      setChecking(true)
      setChecks(initialChecks.map(check => ({ ...check, status: 'running', detail: 'Checking' })))
      try { setChecks(await window.citadex.setup.check(initial)) }
      catch { setError('Could not run Setup checks. Check the folder paths and try again.') }
      finally { if (active) setChecking(false) }
    }).catch(() => { if (active) setError('Could not load Setup paths. Restart Citadex Notebook to try again.') })
    return () => { active = false }
  }, [])

  async function runChecks() {
    if (!paths) return
    setChecking(true)
    setError(undefined)
    setChecks(initialChecks.map(check => ({ ...check, status: 'running', detail: 'Checking' })))
    try { setChecks(await window.citadex.setup.check(paths)) }
    catch { setError('Could not run Setup checks. Check the folder paths and try again.') }
    finally { setChecking(false) }
  }

  async function finish() {
    if (!paths) return
    setFinishing(true)
    setError(undefined)
    try {
      await window.citadex.setup.complete(paths, true)
      setConfirming(false)
      onComplete()
    } catch { setError('Could not save Setup. Check the folder paths and try again.') }
    finally { setFinishing(false) }
  }

  const setPath = (key: keyof SetupPaths, value: string) => {
    setChecks(initialChecks)
    setError(undefined)
    setPaths(current => {
      if (!current) return current
      const next = { ...current, [key]: value }
      if (key === 'appDataRoot') next.modelsRoot = `${value.replace(/[\\/]+$/, '')}/models`
      return next
    })
  }
  const done = !checking && checks.every(check => check.status === 'passed' || check.status === 'failed')
  const failures = checks.filter(check => check.status === 'failed').length

  return <main className="mx-auto flex w-full max-w-content-max flex-col gap-8 px-6 py-8 max-compact:px-4" data-area="setup">
    <header className="flex items-center gap-4">
      {onBack && <IconButton className="-ml-2" icon="arrow-left" label="Back" onClick={onBack} />}
      <div><h1 className="cx-text-page-title m-0">Setup</h1><p className="m-0 mt-2 text-body text-ink-muted">Choose where Citadex Notebook keeps your work, then check your computer and local models.</p></div>
    </header>
    <section className="flex flex-col gap-4" aria-labelledby="storage-title">
      <h2 className="cx-text-sheet-title m-0" id="storage-title">1. Storage folder on D:</h2>
      <TextField label="Storage folder" hint="Sources, Artifacts and Trash are kept here." value={paths?.storageRoot ?? ''} onChange={event => setPath('storageRoot', event.currentTarget.value)} />
    </section>
    <section className="flex flex-col gap-4" aria-labelledby="app-data-title">
      <h2 className="cx-text-sheet-title m-0" id="app-data-title">2. App data and models on C:</h2>
      <TextField label="App-data folder" value={paths?.appDataRoot ?? ''} onChange={event => setPath('appDataRoot', event.currentTarget.value)} />
      <TextField label="Models folder" hint="Models stay on C: for faster loading. No files are downloaded." value={paths?.modelsRoot ?? ''} onChange={event => setPath('modelsRoot', event.currentTarget.value)} />
    </section>
    <section className="flex flex-col gap-4" aria-labelledby="checks-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="cx-text-sheet-title m-0" id="checks-title">3. Hardware and model files</h2>
        <Button disabled={!paths || checking} onClick={() => void runChecks()}>Run checks</Button>
      </div>
      <List aria-label="Setup checks"><ul className="m-0 list-none p-0" aria-live="polite">{checks.slice(0, 3).map(check => <SetupCheckRow key={check.title} {...check} />)}</ul></List>
    </section>
    <section className="flex flex-col gap-4" aria-labelledby="engines-title">
      <h2 className="cx-text-sheet-title m-0" id="engines-title">4. Engine self-tests</h2>
      <List aria-label="Engine self-tests"><ul className="m-0 list-none p-0" aria-live="polite">{checks.slice(3).map(check => <SetupCheckRow key={check.title} {...check} />)}</ul></List>
    </section>
    {error && <p className="m-0 text-meta text-danger" role="alert">{error}</p>}
    <footer className="flex justify-end border-t border-line pt-4">
      <Button variant="primary" disabled={!done || !paths || finishing} loading={finishing} onClick={() => setConfirming(true)}>Continue</Button>
    </footer>
    {confirming && <Dialog size="sm" open alert title="Finish Setup?" onClose={finishing ? undefined : () => setConfirming(false)} footer={<>
      <Button variant="ghost" disabled={finishing} onClick={() => setConfirming(false)}>Review checks</Button>
      <Button variant="primary" loading={finishing} onClick={() => void finish()}>{failures ? 'Continue with warnings' : 'Finish Setup'}</Button>
    </>}>
      <p className="cx-text-body">Citadex Notebook will create the storage folder if it is missing and save these paths. {failures ? `${failures} checks need attention; you can continue and run Setup again later.` : 'You can run Setup again from Settings.'}</p>
    </Dialog>}
  </main>
}
