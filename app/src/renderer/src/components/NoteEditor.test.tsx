// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { renderWithTooltipProvider as render } from './test-utils'
import { NoteEditor } from './NoteEditor'
import { CitationChip } from './CitationChip'

beforeEach(() => {
  vi.useFakeTimers()
  // Testing Library detects fake timers through this compatibility name.
  vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
  // jsdom does not implement layout; ProseMirror scrolls the DOM selection after edits.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  HTMLElement.prototype.getClientRects = () => [] as unknown as DOMRectList
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
const advance = async (ms: number) => { await act(() => vi.advanceTimersByTimeAsync(ms)) }

test('autoFocus focuses the writing area with the initial Markdown already mounted', async () => {
  render(<NoteEditor autoFocus markdown="A draft" title="Note" onTitleChange={() => {}} onSave={() => {}} renderCitation={() => null} />)
  expect(document.querySelector('[data-area="note-editor"]')).not.toBeNull()
  await advance(20)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  expect(text.textContent).toBe('A draft')
  expect(document.activeElement).toBe(text)
})

function placeCaretAtEnd(element: HTMLElement) {
  element.focus()
  const range = document.createRange()
  range.selectNodeContents(element)
  range.collapse(false)
  window.getSelection()?.removeAllRanges()
  window.getSelection()?.addRange(range)
}

test('opens with the Note and title already rendered, then saves 500 ms after typing stops', async () => {
  const onSave = vi.fn()
  const onTitleChange = vi.fn()
  render(<NoteEditor markdown="A Note" title="Research" onTitleChange={onTitleChange} onSave={onSave} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  expect(text.textContent).toBe('A Note')
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Note title' }).value).toBe('Research')
  expect(onSave).not.toHaveBeenCalled()
  placeCaretAtEnd(text)
  await user().keyboard('!')
  await advance(499)
  expect(onSave).not.toHaveBeenCalled()
  await user().keyboard('?')
  await advance(499)
  expect(onSave).not.toHaveBeenCalled()
  await advance(1)
  expect(onSave).toHaveBeenCalledExactlyOnceWith('A Note!?')
  expect(screen.getByRole('status').textContent).toBe('Saved')
  await advance(2000)
  expect(screen.getByRole('status').textContent).toBe('')
})

test('shows the empty title placeholder in sentence case', () => {
  render(<NoteEditor markdown="" title="" onTitleChange={() => {}} onSave={() => {}} renderCitation={() => null} />)
  expect(screen.getByRole('textbox', { name: 'Note title' }).getAttribute('placeholder')).toBe('Untitled note')
})

test('headings, lists, links, quotes and live citation markers round-trip as Markdown', async () => {
  const markdown = '# Research\n\n## Findings\n\n- First\n- Second\n\n1. Read\n2. Write\n\n> A quote\n\n[Source](https://example.com) [[cite:study-p5]]\n\nEnd'
  const onSave = vi.fn()
  const onOpen = vi.fn()
  const citation = { id: 'study-p5', n: 1, sourceTitle: 'Study', page: 'p. 5', quote: 'A cited finding.' }
  render(<NoteEditor markdown={markdown} title="Research" onTitleChange={() => {}} onSave={onSave} renderCitation={id => id === citation.id && <CitationChip citation={citation} onOpen={onOpen} />} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  expect(screen.getByRole('heading', { level: 1, name: 'Research' })).toBeTruthy()
  expect(screen.getAllByRole('listitem')).toHaveLength(4)
  expect(screen.getByRole('link', { name: 'Source' }).getAttribute('href')).toBe('https://example.com')
  // TipTap mounts React node views in a microtask after the editor content.
  await act(async () => {})
  const chip = screen.getByRole('button', { name: 'Citation 1: Study, p. 5' })
  await user().hover(chip)
  await advance(300)
  expect(screen.getByText('A cited finding.')).toBeTruthy()
  await user().click(chip)
  expect(onOpen).toHaveBeenCalledWith(citation)
  placeCaretAtEnd(text)
  await user().keyboard('!')
  await advance(500)
  expect(onSave).toHaveBeenLastCalledWith(`${markdown}!`)
})

test('one Backspace removes a whole citation and preserves the surrounding text', async () => {
  const onSave = vi.fn()
  render(<NoteEditor markdown="Finding [[cite:study]]" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => <CitationChip citation={{ n: 1, sourceTitle: 'Study', page: 'p. 5', quote: 'Finding' }} onOpen={() => {}} />} />)
  await act(async () => {})
  placeCaretAtEnd(screen.getByRole('textbox', { name: 'Note text' }))
  await user().keyboard('{Backspace}')
  expect(screen.queryByRole('button', { name: 'Citation 1: Study, p. 5' })).toBeNull()
  await advance(500)
  expect(onSave).toHaveBeenLastCalledWith('Finding ')
})

test('inline and block equations render as maths and round-trip with a trailing newline', async () => {
  const markdown = 'Energy $E=mc^2$.\n\n$$\n\\frac{a}{b}\n$$\n\nEnd\n'
  const onSave = vi.fn()
  const { container } = render(<NoteEditor markdown={markdown} title="Equations" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  await act(async () => {})
  expect(container.querySelectorAll('math')).toHaveLength(2)
  expect(container.querySelector('math[display="block"] annotation')?.textContent).toBe('\\frac{a}{b}')
  placeCaretAtEnd(screen.getByRole('textbox', { name: 'Note text' }))
  await user().keyboard('!')
  await advance(500)
  expect(onSave).toHaveBeenLastCalledWith('Energy $E=mc^2$.\n\n$$\n\\frac{a}{b}\n$$\n\nEnd!\n')
})

test('blur and unmount flush unsaved text without saving it twice', async () => {
  const onSave = vi.fn()
  const { unmount } = render(<NoteEditor markdown="Draft" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  placeCaretAtEnd(text)
  await user().keyboard('!')
  await user().tab({ shift: true })
  expect(onSave).toHaveBeenLastCalledWith('Draft!')
  await advance(500)
  expect(onSave).toHaveBeenCalledTimes(1)
  placeCaretAtEnd(text)
  await user().keyboard('?')
  unmount()
  expect(onSave).toHaveBeenLastCalledWith('Draft!?')
  await advance(500)
  expect(onSave).toHaveBeenCalledTimes(2)
})

test('announces a failed save and retries the retained text after 500 ms', async () => {
  let rejectSave!: (error: Error) => void
  const onSave = vi.fn().mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectSave = reject })).mockResolvedValue(undefined)
  render(<NoteEditor markdown="Draft" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  placeCaretAtEnd(screen.getByRole('textbox', { name: 'Note text' }))
  await user().keyboard('!')
  await advance(500)
  expect(screen.getByText('Saving…').getAttribute('aria-hidden')).toBe('true')
  expect(screen.getByRole('status').textContent).toBe('')
  await act(async () => { rejectSave(new Error('Disk busy')) })
  expect(screen.getByRole('status').textContent).toBe("Couldn't save. Retrying…")
  expect(screen.getByRole('textbox', { name: 'Note text' }).textContent).toBe('Draft!')
  await advance(499)
  expect(onSave).toHaveBeenCalledTimes(1)
  await advance(1)
  expect(onSave).toHaveBeenNthCalledWith(2, 'Draft!')
  expect(screen.getByRole('status').textContent).toBe('Saved')
})

test.each(['debounce', 'unmount'])('edits made during a pending save are flushed after %s', async trigger => {
  let finishSave!: () => void
  const onSave = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { finishSave = resolve })).mockResolvedValue(undefined)
  const { unmount } = render(<NoteEditor markdown="Draft" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  placeCaretAtEnd(screen.getByRole('textbox', { name: 'Note text' }))
  await user().keyboard('!')
  await advance(500)
  await user().keyboard('?')
  if (trigger === 'unmount') unmount()
  else await advance(500)
  expect(onSave).toHaveBeenCalledTimes(1)
  await act(async () => { finishSave() })
  expect(onSave).toHaveBeenNthCalledWith(2, 'Draft!?')
  if (trigger !== 'unmount') expect(screen.getByRole('status').textContent).toBe('Saved')
})

test('Ctrl+K opens a URL field, applies a link to the selection and restores editor focus', async () => {
  const onSave = vi.fn()
  render(<NoteEditor markdown="Study" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  placeCaretAtEnd(text)
  await user().keyboard('{Control>}a{/Control}{Control>}k{/Control}')
  const url = screen.getByRole('textbox', { name: 'URL' })
  expect(document.activeElement).toBe(url)
  await user().type(url, 'https://example.com')
  await user().keyboard('{Enter}')
  await advance(20)
  expect(screen.queryByRole('textbox', { name: 'URL' })).toBeNull()
  expect(document.activeElement).toBe(text)
  expect(screen.getByRole('link', { name: 'Study' }).getAttribute('href')).toBe('https://example.com')
  await advance(500)
  expect(onSave).toHaveBeenLastCalledWith('[Study](https://example.com)')
})

test.each([
  ['# Heading', 'h1', '# Heading'],
  ['## Heading', 'h2', '## Heading'],
  ['- Item', 'ul li', '- Item'],
  ['1. Item', 'ol li', '1. Item'],
  ['> Quote', 'blockquote', '> Quote'],
  ['**bold**', 'strong', '**bold**'],
  ['*italic*', 'em', '*italic*'],
  ['`code`', 'code', '`code`'],
] as const)('Markdown shortcut %s formats the Note', async (keys, selector, expected) => {
  const onSave = vi.fn()
  render(<NoteEditor markdown="" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  placeCaretAtEnd(text)
  await user().keyboard(keys)
  expect(text.querySelector(selector)).toBeTruthy()
  await advance(500)
  expect(onSave).toHaveBeenLastCalledWith(expected)
})

test.each([['b', 'strong', '**Study**'], ['i', 'em', '*Study*']] as const)('Ctrl+%s formats the selection', async (key, selector, expected) => {
  const onSave = vi.fn()
  render(<NoteEditor markdown="Study" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  placeCaretAtEnd(text)
  await user().keyboard(`{Control>}a{/Control}{Control>}${key}{/Control}`)
  expect(text.querySelector(selector)?.textContent).toBe('Study')
  await advance(500)
  expect(onSave).toHaveBeenLastCalledWith(expected)
})

test('the selection toolbar applies formatting and exposes a link action', async () => {
  render(<NoteEditor markdown="Study" title="Note" onTitleChange={() => {}} onSave={() => {}} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  placeCaretAtEnd(text)
  await user().keyboard('{Control>}a{/Control}')
  await advance(300)
  expect(screen.getByRole('toolbar', { name: 'Text formatting' })).toBeTruthy()
  for (const name of ['Bold', 'Italic', 'Link', 'Heading', 'Quote']) expect(screen.getByRole('button', { name })).toBeTruthy()
  await user().click(screen.getByRole('button', { name: 'Bold' }))
  expect(text.querySelector('strong')?.textContent).toBe('Study')
  await user().click(screen.getByRole('button', { name: 'Heading' }))
  expect(text.querySelector('h1')?.textContent).toBe('Study')
  await user().click(screen.getByRole('button', { name: 'Quote' }))
  expect(text.querySelector('blockquote')?.textContent).toBe('Study')
  await user().click(screen.getByRole('button', { name: 'Link' }))
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'URL' }))
  await user().keyboard('{Escape}')
  await advance(20)
  expect(document.activeElement).toBe(text)
})

test('an empty Note exposes the writing placeholder and a labelled multiline textbox', async () => {
  const onTitleChange = vi.fn()
  render(<NoteEditor markdown="" title="Note" onTitleChange={onTitleChange} onSave={() => {}} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  expect(text.getAttribute('aria-multiline')).toBe('true')
  expect(text.querySelector('[data-placeholder]')?.getAttribute('data-placeholder')).toBe('Start writing, or type # for a heading')
  await user().type(screen.getByRole('textbox', { name: 'Note title' }), '!')
  expect(onTitleChange).toHaveBeenLastCalledWith('Note!')
  expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite')
})

test.each([['$x^2$', 'inline', '$x^2$'], ['$$x^2$$', 'block', '$$\nx^2\n$$']] as const)('typing %s produces an %s equation', async (keys, display, expected) => {
  const onSave = vi.fn()
  render(<NoteEditor markdown="" title="Note" onTitleChange={() => {}} onSave={onSave} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  placeCaretAtEnd(text)
  await user().keyboard(keys)
  await act(async () => {})
  expect(text.querySelector('math')?.getAttribute('display') ?? 'inline').toBe(display)
  expect(text.querySelector('annotation')?.textContent).toBe('x^2')
  await advance(500)
  expect(onSave).toHaveBeenLastCalledWith(expected)
})

test('the selection toolbar supports keyboard navigation and activation', async () => {
  render(<NoteEditor markdown="Study" title="Note" onTitleChange={() => {}} onSave={() => {}} renderCitation={() => null} />)
  const text = screen.getByRole('textbox', { name: 'Note text' })
  placeCaretAtEnd(text)
  await user().keyboard('{Control>}a{/Control}')
  await advance(300)
  await user().tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bold' }))
  const toolbar = screen.getByRole('toolbar', { name: 'Text formatting' })
  const buttons = Array.from(toolbar.querySelectorAll('button'))
  expect(toolbar.tabIndex).toBe(-1)
  expect(buttons.map(button => button.tabIndex)).toEqual([0, -1, -1, -1, -1])
  await user().keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Italic' }))
  expect(buttons.map(button => button.tabIndex)).toEqual([-1, 0, -1, -1, -1])
  await user().keyboard('{Enter}')
  expect(text.querySelector('em')?.textContent).toBe('Study')
  await advance(20)
  expect(document.activeElement).toBe(text)
  await user().tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Bold' }))
  await user().keyboard('{ArrowLeft}')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quote' }))
  await user().keyboard('{ArrowRight} ')
  expect(text.querySelector('strong em')?.textContent).toBe('Study')
})
