// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ArtifactTheme, IllustrationStyle } from '../../shared/artifact-themes'
import { SettingsArtifactThemes } from './SettingsArtifactThemes'
import { TooltipProvider } from './components/ui/tooltip'

vi.mock('./components/ThemeCard', () => ({
  ThemeSample: () => <div role="img" aria-label="Sample slide" />,
  ThemeCard: ({ theme, onOpen, onAction }: { theme: ArtifactTheme & { builtIn?: boolean; isDefault?: boolean }; onOpen: () => void; onAction: (action: string) => void }) => <article aria-label={theme.name}>
    {theme.isDefault && <span>Default</span>}
    <button onClick={onOpen}>Edit {theme.name} theme</button>
    <button onClick={() => onAction('set-default')}>Set {theme.name} default</button>
    <button onClick={() => onAction('duplicate')}>Duplicate {theme.name}</button>
    {!theme.builtIn && <><button onClick={() => onAction('rename')}>Rename {theme.name}</button><button onClick={() => onAction('delete')}>Delete {theme.name}</button></>}
    {theme.builtIn && <button onClick={() => onAction('restore-default')}>Restore {theme.name}</button>}
  </article>,
}))

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(window, 'citadex')
})

const paper: ArtifactTheme = {
  id: 'paper', name: 'Paper', builtin: true, description: '', defaultIllustrationStyle: 'vector', illustrationPalette: 'navy and gold',
  tokens: { 'at-paper': '#FBFAF7', 'at-ink': '#1F2430', 'at-accent': '#2F6FDB', 'at-accent-2': '#D9483B', 'at-accent-3': '#2E9E6A', 'at-accent-4': '#E3A21A', 'at-font-display': '"Kalam", sans-serif', 'at-font-body': '"Atkinson Hyperlegible Next", sans-serif' },
}
const vector: IllustrationStyle = { id: 'vector', name: 'Vector', phrase: '', sheet: null, builtin: true }

function bridge(themes: ArtifactTheme[] = [paper]) {
  const styles = [vector]
  const api = {
    list: vi.fn(async () => themes), get: vi.fn(async (id: string) => themes.find(theme => theme.id === id) ?? null),
    update: vi.fn(async (id: string, changes: Partial<ArtifactTheme>) => {
      const theme = themes.find(item => item.id === id)!
      if (changes.tokens?.['at-ink'] === '#FFFFFF' && theme.tokens['at-paper'] === '#FBFAF7') throw new Error('Artifact theme text contrast is too low')
      Object.assign(theme, changes, changes.tokens ? { tokens: { ...theme.tokens, ...changes.tokens } } : {})
      return structuredClone(theme)
    }), restore: vi.fn(async (id: string) => themes.find(theme => theme.id === id)!),
    restoreIllustrationPalette: vi.fn(async (id: string) => structuredClone(themes.find(theme => theme.id === id)!)),
    create: vi.fn(async (sourceId: string, name: string) => { const created = { ...structuredClone(themes.find(theme => theme.id === sourceId)!), id: 'new-theme', name, builtin: false }; themes.push(created); return created }),
    rename: vi.fn(async (id: string, name: string) => { const theme = themes.find(item => item.id === id)!; theme.name = name; return structuredClone(theme) }),
    delete: vi.fn(async (id: string) => { themes.splice(themes.findIndex(theme => theme.id === id), 1) }),
    getDefault: vi.fn(async () => themes[0]!), setDefault: vi.fn(async () => {}),
    listStyles: vi.fn(async () => styles),
  }
  Object.defineProperty(window, 'citadex', { configurable: true, value: { artifactThemes: api } })
  return api
}

function renderThemes() {
  return render(<TooltipProvider><SettingsArtifactThemes /></TooltipProvider>)
}

it('loads themes and marks the stored default', async () => {
  const api = bridge()
  renderThemes()
  expect(await screen.findByRole('heading', { name: 'Artifact themes' })).toBeTruthy()
  expect(await screen.findByText('Default')).toBeTruthy()
  expect(api.getDefault).toHaveBeenCalled()
})

it('adds a theme by copying a selected theme and a new name', async () => {
  const api = bridge()
  renderThemes()
  fireEvent.click(await screen.findByRole('button', { name: 'New theme' }))
  const dialog = await screen.findByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText('Theme name'), { target: { value: 'My paper' } })
  fireEvent.click(within(dialog).getByRole('button', { name: 'Create theme' }))
  await waitFor(() => expect(api.create).toHaveBeenCalledWith('paper', 'My paper'))
  expect(await screen.findByRole('article', { name: 'My paper' })).toBeTruthy()
})

it('renames and deletes a user theme after confirmation', async () => {
  const userTheme = { ...paper, id: 'user', name: 'My theme', builtin: false }
  const api = bridge([paper, userTheme])
  renderThemes()
  fireEvent.click(await screen.findByRole('button', { name: 'Rename My theme' }))
  const rename = await screen.findByRole('dialog')
  fireEvent.change(within(rename).getByLabelText('Theme name'), { target: { value: 'Renamed' } })
  fireEvent.click(within(rename).getByRole('button', { name: 'Rename theme' }))
  await waitFor(() => expect(api.rename).toHaveBeenCalledWith('user', 'Renamed'))
  fireEvent.click(screen.getByRole('button', { name: 'Delete Renamed' }))
  const deletion = await screen.findByRole('alertdialog')
  fireEvent.click(within(deletion).getByRole('button', { name: 'Delete theme' }))
  await waitFor(() => expect(api.delete).toHaveBeenCalledWith('user'))
})

it('sets the default, restores a built-in and keeps a rejected contrast value', async () => {
  const api = bridge()
  renderThemes()
  fireEvent.click(await screen.findByRole('button', { name: 'Set Paper default' }))
  await waitFor(() => expect(api.setDefault).toHaveBeenCalledWith('paper'))
  fireEvent.click(screen.getByRole('button', { name: 'Restore Paper' }))
  const restore = await screen.findByRole('alertdialog')
  fireEvent.click(within(restore).getByRole('button', { name: 'Restore default' }))
  await waitFor(() => expect(api.restore).toHaveBeenCalledWith('paper'))
  fireEvent.click(screen.getByRole('button', { name: 'Edit Paper theme' }))
  const ink = await screen.findByLabelText('Ink')
  fireEvent.change(ink, { target: { value: '#FFFFFF' } })
  fireEvent.keyDown(ink, { key: 'Enter' })
  expect(await screen.findByText(/Ink needs more contrast with the background/)).toBeTruthy()
  expect((ink as HTMLInputElement).value).toBe('#1F2430')
  expect(api.update).not.toHaveBeenCalled()
})

it.each([true, false])('restores Illustration colours from the store for a theme with builtin=%s', async builtin => {
  const user = userEvent.setup()
  const theme = { ...structuredClone(paper), id: builtin ? 'paper' : 'user', name: builtin ? 'Paper' : 'My theme', builtin, illustrationPalette: 'colours saved before opening Settings' }
  const api = bridge([theme])
  api.restoreIllustrationPalette.mockResolvedValue({ ...theme, illustrationPalette: 'current source colours returned by the store' })
  renderThemes()
  await user.click(await screen.findByRole('button', { name: `Edit ${theme.name} theme` }))
  const editor = within(screen.getByRole('region', { name: `Edit ${theme.name}` }))
  const colours = editor.getByRole('textbox', { name: 'Illustration colours' }) as HTMLInputElement
  expect(colours.value).toBe('colours saved before opening Settings')

  await user.click(editor.getByRole('button', { name: 'Restore' }))

  await waitFor(() => expect(api.restoreIllustrationPalette).toHaveBeenCalledWith(theme.id))
  await waitFor(() => expect(colours.value).toBe('current source colours returned by the store'))
  expect(api.update).not.toHaveBeenCalled()
  expect(api.restore).not.toHaveBeenCalled()
})
