// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Setup } from './Setup'
import { renderWithTooltipProvider } from './components/test-utils'

const paths = { storageRoot: 'D:/Citadex', appDataRoot: 'C:/Citadex', modelsRoot: 'C:/Citadex/models', doclingProject: 'D:/Citadex/spikes/parse' }

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('shows the setup checks and lets the owner continue with warnings after confirming storage creation', async () => {
  const user = userEvent.setup()
  const complete = vi.fn(async () => {})
  vi.stubGlobal('citadex', { setup: {
    paths: vi.fn(async () => paths),
    check: vi.fn(async () => [
      { title: 'Graphics card', status: 'failed', detail: 'NVIDIA GPU not detected', fix: 'Use an NVIDIA GPU with at least 12,000 MiB VRAM.' },
      { title: 'Disk space', status: 'passed', detail: 'Enough free space' },
      { title: 'Model files', status: 'passed', detail: '5 of 5 files checked' },
      { title: 'llama-server', status: 'passed', detail: 'Ready' },
      { title: 'audio.cpp', status: 'passed', detail: 'Ready' },
      { title: 'Docling', status: 'passed', detail: 'Ready' },
    ]), complete,
  } })
  const onComplete = vi.fn()
  renderWithTooltipProvider(<Setup onComplete={onComplete} />)

  expect(document.querySelectorAll('[data-area="setup"]')).toHaveLength(1)
  expect(await screen.findByText('Use an NVIDIA GPU with at least 12,000 MiB VRAM.')).toBeDefined()
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await user.click(screen.getByRole('button', { name: 'Continue with warnings' }))

  expect(complete).toHaveBeenCalledWith(paths, true)
  expect(onComplete).toHaveBeenCalledOnce()
})

test('renders each model file problem on its own line', async () => {
  vi.stubGlobal('citadex', { setup: {
    paths: vi.fn(async () => paths),
    check: vi.fn(async () => [
      { title: 'Graphics card', status: 'passed', detail: 'Ready' },
      { title: 'Disk space', status: 'passed', detail: 'Ready' },
      { title: 'Model files', status: 'failed', detail: '3 of 5 found', fix: 'Missing C:/models/one.gguf\nC:/models/two.gguf: expected 10 bytes, found 8 bytes' },
    ]),
    complete: vi.fn(async () => {}),
  } })
  renderWithTooltipProvider(<Setup onComplete={() => {}} />)

  await screen.findByText('Model files')
  const fixes = screen.getByText('Model files').closest('li')?.querySelector('p.text-body')
  expect(fixes?.textContent).toBe('Missing C:/models/one.gguf\nC:/models/two.gguf: expected 10 bytes, found 8 bytes')
  expect(fixes?.className).toContain('whitespace-pre-line')
})


