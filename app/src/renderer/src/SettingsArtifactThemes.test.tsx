// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ArtifactTheme, IllustrationStyle } from '../../shared/artifact-themes'
import { SettingsArtifactThemes } from './SettingsArtifactThemes'
import { TooltipProvider } from './components/ui/tooltip'

vi.mock('./components/ThemeCard', () => ({
  ThemeSample: ({ slide }: { slide?: { layout?: string; picture?: { src: string } } }) => <div role="img" aria-label="Sample slide" data-layout={slide?.layout ?? 'fixed'} data-picture-src={slide?.picture?.src} />,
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
  const styles = [{ ...vector, phrase: 'Vector style', sheet: 'Vector defaults' }]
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
    listStyles: vi.fn(async () => structuredClone(styles)), updateStyle: vi.fn(async (id: string, changes: Partial<IllustrationStyle>) => Object.assign(styles.find(style => style.id === id)!, changes)),
    restoreStyle: vi.fn(async (id: string) => styles.find(style => style.id === id)!), createStyle: vi.fn(async (sourceId: string, name: string) => { const created = { ...styles.find(style => style.id === sourceId)!, id: 'new-style', name, builtin: false }; styles.push(created); return created }),
    renameStyle: vi.fn(async (id: string, name: string) => Object.assign(styles.find(style => style.id === id)!, { name })), deleteStyle: vi.fn(async (id: string) => { styles.splice(styles.findIndex(style => style.id === id), 1) }),
    canDrawSample: vi.fn(async () => ({ available: true as boolean, reason: undefined as string | undefined })), drawSample: vi.fn(async () => 'data:image/png;base64,ZmFrZQ=='),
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

it('switches the live sample between the four sample layouts', async () => {
  bridge()
  const user = userEvent.setup()
  renderThemes()
  await user.click(await screen.findByRole('button', { name: 'Edit Paper theme' }))

  const editor = within(screen.getByRole('region', { name: 'Edit Paper' }))
  const sample = editor.getByRole('img', { name: 'Sample slide' })
  expect(sample.getAttribute('data-layout')).toBe('Bullets')

  for (const layout of ['Statement', 'Big number', 'Text and picture', 'Bullets']) {
    await user.click(editor.getByRole('button', { name: layout }))
    await waitFor(() => expect(sample.getAttribute('data-layout')).toBe(layout))
  }
  await user.click(editor.getByRole('button', { name: 'Text and picture' }))
  expect(sample.getAttribute('data-picture-src')).toContain('data:image/svg+xml')
  expect(editor.getByRole('group', { name: 'Sample layout' })).toBeTruthy()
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

it('edits and restores a built-in Illustration style description', async () => {
  const api = bridge()
  renderThemes()
  const user = userEvent.setup()
  const styles = await screen.findByRole('region', { name: 'Illustration styles' })
  const description = within(styles).getByLabelText('Vector description')
  await user.clear(description)
  await user.type(description, 'A clean vector drawing')
  await waitFor(() => expect(api.updateStyle).toHaveBeenCalledWith('vector', { sheet: 'A clean vector drawing' }))
  await user.click(within(styles).getByRole('button', { name: 'More options for Vector' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Restore' }))
  await waitFor(() => expect(api.restoreStyle).toHaveBeenCalledWith('vector'))
})

it('creates, renames and deletes a user Illustration style', async () => {
  const api = bridge()
  renderThemes()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'New style' }))
  const createDialog = await screen.findByRole('dialog')
  const newStyleName = within(createDialog).getByLabelText('Illustration style name')
  expect((newStyleName as HTMLInputElement).value).toBe('Copy of Vector')
  await user.clear(newStyleName)
  await user.type(newStyleName, 'Soft sketch')
  await user.click(within(createDialog).getByRole('button', { name: 'Create style' }))
  await waitFor(() => expect(api.createStyle).toHaveBeenCalledWith('vector', 'Soft sketch'))
  await user.click(screen.getByRole('button', { name: 'More options for Soft sketch' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
  const renameDialog = await screen.findByRole('dialog')
  const name = within(renameDialog).getByLabelText('Illustration style name')
  await user.clear(name)
  await user.type(name, 'Ink sketch')
  await user.click(within(renameDialog).getByRole('button', { name: 'Rename style' }))
  await waitFor(() => expect(api.renameStyle).toHaveBeenCalledWith('new-style', 'Ink sketch'))
  await user.click(screen.getByRole('button', { name: 'More options for Ink sketch' }))
  await user.click(await screen.findByRole('menuitem', { name: 'Delete' }))
  const deleteDialog = await screen.findByRole('alertdialog')
  await user.click(within(deleteDialog).getByRole('button', { name: 'Delete style' }))
  await waitFor(() => expect(api.deleteStyle).toHaveBeenCalledWith('new-style'))
})

it('draws and shows an Illustration sample while reporting missing Illustration models', async () => {
  const api = bridge()
  let finishDrawing!: (image: string) => void
  api.drawSample.mockImplementation(() => new Promise(resolve => { finishDrawing = resolve }))
  renderThemes()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Edit Paper theme' }))
  const editor = within(screen.getByRole('region', { name: 'Edit Paper' }))
  await user.click(editor.getByRole('button', { name: 'Draw sample' }))
  expect(editor.getByRole('img', { name: 'Working' })).toBeTruthy()
  finishDrawing('data:image/png;base64,ZmFrZQ==')
  expect(await editor.findByRole('img', { name: 'Illustration sample for Paper' })).toBeTruthy()
  await user.click(editor.getByRole('button', { name: 'Text and picture' }))
  await waitFor(() => expect(editor.getByRole('img', { name: 'Sample slide' }).getAttribute('data-picture-src')).toBe('data:image/png;base64,ZmFrZQ=='))

  api.canDrawSample.mockResolvedValue({ available: false, reason: 'No Illustration model. Run Setup.' })
  cleanup()
  renderThemes()
  await user.click(await screen.findByRole('button', { name: 'Edit Paper theme' }))
  const unavailableEditor = within(screen.getByRole('region', { name: 'Edit Paper' }))
  const draw = unavailableEditor.getByRole('button', { name: 'Draw sample' })
  expect(draw.getAttribute('aria-disabled')).toBe('true')
  expect(draw.hasAttribute('title')).toBe(false)
  expect(document.getElementById(draw.getAttribute('aria-describedby')!)?.textContent).toBe('No Illustration model. Run Setup.')
  expect(unavailableEditor.queryByText('No Illustration model. Run Setup.', { selector: 'p' })).toBeNull()
})

it('saves the chosen default Illustration style and changes both Copy from sources', async () => {
  const api = bridge([paper, { ...paper, id: 'ink', name: 'Ink', builtin: false }])
  api.listStyles.mockImplementation(async () => [{ ...vector, phrase: 'Vector style', sheet: 'Vector defaults' }, { id: 'woodcut', name: 'Woodcut Print', phrase: '', sheet: '', builtin: true }])
  renderThemes()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Edit Paper theme' }))
  await user.click(await screen.findByRole('combobox', { name: 'Default Illustration style' }))
  await user.click(await screen.findByRole('option', { name: 'Woodcut Print' }))
  await waitFor(() => expect(api.update).toHaveBeenCalledWith('paper', expect.objectContaining({ defaultIllustrationStyle: 'woodcut' })))
  await user.click(screen.getByRole('button', { name: 'New style' }))
  let dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('combobox', { name: 'Copy from' }))
  await user.click(await screen.findByRole('option', { name: 'Woodcut Print' }))
  await user.click(within(dialog).getByRole('button', { name: 'Create style' }))
  await waitFor(() => expect(api.createStyle).toHaveBeenCalledWith('woodcut', expect.any(String)))
  await user.click(screen.getByRole('button', { name: 'New theme' }))
  dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('combobox', { name: 'Copy from' }))
  await user.click(await screen.findByRole('option', { name: 'Ink' }))
  await user.type(within(dialog).getByLabelText('Theme name'), 'Ink copy')
  await user.click(within(dialog).getByRole('button', { name: 'Create theme' }))
  await waitFor(() => expect(api.create).toHaveBeenCalledWith('ink', 'Ink copy'))
})
