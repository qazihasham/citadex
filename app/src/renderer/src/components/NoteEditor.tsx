import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { Placeholder } from '@tiptap/extensions'
import { NoteCitation, NoteInlineEquation, NoteBlockEquation } from './note-editor-nodes'
import { TextField } from './TextField'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { Popover, PopoverAnchor, PopoverContent } from './ui/popover'

export type NoteEditorProps = {
  markdown: string
  title: string
  onTitleChange: (title: string) => void
  onSave: (markdown: string) => void | Promise<void>
  renderCitation: (id: string) => ReactNode
  autoFocus?: boolean
}

export function NoteEditor({ markdown, title, onTitleChange, onSave, renderCitation, autoFocus = false }: NoteEditorProps) {
  const [status, setStatus] = useState('')
  const [linkOpen, setLinkOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [toolbarIndex, setToolbarIndex] = useState(0)
  const toolbar = useRef<HTMLDivElement>(null)
  const linkSelection = useRef({ from: 0, to: 0 })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const statusTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saving = useRef(false)
  const queued = useRef(false)
  const mounted = useRef(true)
  const pending = useRef({ text: markdown, saved: markdown, onSave })
  useEffect(() => { pending.current.onSave = onSave }, [onSave])
  const save = useCallback(async function savePending() {
    clearTimeout(timer.current)
    if (saving.current) { queued.current = true; return }
    if (pending.current.text === pending.current.saved) return
    queued.current = false
    const text = pending.current.text
    saving.current = true
    clearTimeout(statusTimer.current)
    if (mounted.current) setStatus('Saving…')
    try {
      await pending.current.onSave(text)
      pending.current.saved = text
      if (mounted.current && pending.current.text === text) {
        setStatus('Saved')
        statusTimer.current = setTimeout(() => setStatus(''), 2000)
      }
    } catch {
      if (mounted.current) {
        setStatus("Couldn't save. Retrying…")
        timer.current = setTimeout(() => { void savePending() }, 500)
      }
    } finally {
      saving.current = false
      if (queued.current && pending.current.saved === text) void savePending()
    }
  }, [])
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
      clearTimeout(statusTimer.current)
      void save()
    }
  }, [save])
  const editor = useEditor({
    extensions: [StarterKit.configure({ trailingNode: false, link: { openOnClick: false } }), Markdown, NoteCitation.configure({ renderCitation }), NoteInlineEquation, NoteBlockEquation,
      Placeholder.configure({ placeholder: 'Start writing, or type # for a heading', showOnlyWhenEditable: true }),
    ],
    content: markdown,
    contentType: 'markdown',
    immediatelyRender: true,
    autofocus: autoFocus,
    editorProps: {
      attributes: { role: 'textbox', 'aria-label': 'Note text', 'aria-multiline': 'true', class: 'note-text outline-none' },
      handleKeyDown: (view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          const { from, to, $from } = view.state.selection
          linkSelection.current = { from, to }
          setUrl($from.marks().find(mark => mark.type.name === 'link')?.attrs.href ?? '')
          setLinkOpen(true)
          return true
        }
        return false
      },
    },
    onFocus: () => setToolbarIndex(0),
    onBlur: () => { void save() },
    onUpdate: ({ editor }) => {
      pending.current.text = editor.getMarkdown() + (markdown.match(/\n+$/)?.[0] ?? '')
      clearTimeout(statusTimer.current)
      setStatus('')
      clearTimeout(timer.current)
      timer.current = setTimeout(() => { void save() }, 500)
    },
  })
  const formatting = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor?.isActive('bold'), italic: editor?.isActive('italic'),
    link: editor?.isActive('link'), heading: editor?.isActive('heading'), quote: editor?.isActive('blockquote'),
  }) })

  return <div className="mx-auto w-full max-w-measure p-6 max-compact:p-4" data-area="note-editor">
    <div className="mb-6 flex items-start gap-4">
      <input aria-label="Note title" placeholder="Untitled note" value={title} onChange={event => onTitleChange(event.target.value)} className="min-w-0 flex-1 border-0 bg-transparent text-page-title text-ink outline-none focus-visible:focus-ring" />
      <span role="status" aria-live="polite" className="min-h-6 text-caption text-ink-subtle">{status === 'Saving…' ? '' : status}</span>
      {status === 'Saving…' && <span aria-hidden="true" className="text-caption text-ink-subtle">Saving…</span>}
    </div>
    {editor && <BubbleMenu editor={editor} ref={toolbar} tabIndex={-1} options={{ onShow: () => {
      // BubbleMenu sets its container's tabIndex to 0 when it registers.
      if (toolbar.current) toolbar.current.tabIndex = -1
    } }} role="toolbar" aria-label="Text formatting" className="note-toolbar z-menu flex rounded-lg border border-line-strong bg-surface-3 p-1 shadow-pop" onMouseDown={event => event.preventDefault()} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); editor.commands.focus(); return }
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
      setToolbarIndex(next)
      buttons[next]?.focus()
    }}>
      <IconButton size="xs" tabIndex={toolbarIndex === 0 ? 0 : -1} icon="bold" label="Bold" pressed={formatting?.bold} onClick={() => editor.chain().focus().toggleBold().run()} />
      <IconButton size="xs" tabIndex={toolbarIndex === 1 ? 0 : -1} icon="italic" label="Italic" pressed={formatting?.italic} onClick={() => editor.chain().focus().toggleItalic().run()} />
      <IconButton size="xs" tabIndex={toolbarIndex === 2 ? 0 : -1} icon="link" label="Link" pressed={formatting?.link} onClick={() => {
        const { from, to } = editor.state.selection
        linkSelection.current = { from, to }
        setUrl(editor.getAttributes('link').href ?? '')
        setLinkOpen(true)
      }} />
      <IconButton size="xs" tabIndex={toolbarIndex === 3 ? 0 : -1} icon="heading" label="Heading" pressed={formatting?.heading} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} />
      <IconButton size="xs" tabIndex={toolbarIndex === 4 ? 0 : -1} icon="quote" label="Quote" pressed={formatting?.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
    </BubbleMenu>}
    <Popover open={linkOpen} onOpenChange={setLinkOpen}>
      <PopoverAnchor asChild><EditorContent editor={editor} /></PopoverAnchor>
      <PopoverContent aria-label="Edit link" className="w-(--popover-w) max-w-full p-3" onCloseAutoFocus={event => { event.preventDefault(); editor?.commands.focus() }}>
        <form className="flex flex-col gap-2" onSubmit={event => {
          event.preventDefault()
          const chain = editor?.chain().focus().setTextSelection(linkSelection.current).extendMarkRange('link')
          if (url.trim()) chain?.setLink({ href: url.trim() }).run()
          else chain?.unsetLink().run()
          setLinkOpen(false)
        }}>
          <TextField label="URL" type="url" value={url} onChange={event => setUrl(event.target.value)} />
          <Button type="submit" size="sm">Apply link</Button>
        </form>
      </PopoverContent>
    </Popover>
  </div>
}
