import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Select } from './Select'
import { TextField } from './TextField'
import { Button } from './Button'
import { Menu } from './Menu'

const sourceTypes = [
  { value: 'article', label: 'Article' }, { value: 'conference paper', label: 'Conference paper' },
  { value: 'book', label: 'Book' }, { value: 'chapter', label: 'Chapter' },
  { value: 'thesis', label: 'Thesis' }, { value: 'report', label: 'Report' },
  { value: 'preprint', label: 'Preprint' }, { value: 'other', label: 'Other' },
] as const

export type BibDetails = {
  type: typeof sourceTypes[number]['value'] | ''
  authors: { given: string; family: string }[]
  year: string
  venue: string
  volume: string
  issue: string
  pages: string
  doi: string
  url: string
  citationKey: string
}
export type DetailsOrigin = 'pdf' | 'bibtex' | 'ai' | 'user'
export type DetailsFieldsProps = {
  value: BibDetails
  origins?: Partial<Record<keyof BibDetails, DetailsOrigin>>
  aiPage?: Partial<Record<keyof BibDetails, 1 | 2>>
  citationKeyError?: string
  onChange: (next: BibDetails) => void
}

export function DetailsFields({ value, origins = {}, aiPage = {}, citationKeyError, onChange }: DetailsFieldsProps) {
  const id = useId()
  const [edited, setEdited] = useState<Partial<Record<keyof BibDetails, boolean>>>({})
  const [authorKeys, setAuthorKeys] = useState(() => value.authors.map((_, index) => index))
  const nextAuthorKey = useRef(value.authors.length)
  const focusedAuthorControl = useRef<HTMLElement | null>(null)
  const [announcement, setAnnouncement] = useState('')
  useLayoutEffect(() => {
    focusedAuthorControl.current?.focus()
    focusedAuthorControl.current = null
  })
  const change = <K extends keyof BibDetails>(field: K, next: BibDetails[K]) => {
    setEdited(previous => ({ ...previous, [field]: true }))
    onChange({ ...value, [field]: next })
  }
  const moveAuthor = (index: number, offset: number) => {
    const destination = index + offset
    if (destination < 0 || destination >= value.authors.length) return
    const authors = [...value.authors]
    const [author] = authors.splice(index, 1)
    authors.splice(destination, 0, author)
    const keys = value.authors.map((_, position) => authorKeys[position] ?? nextAuthorKey.current++)
    const [key] = keys.splice(index, 1)
    keys.splice(destination, 0, key)
    setAuthorKeys(keys)
    change('authors', authors)
    setAnnouncement(`Moved ${author.family || author.given || 'author'} to position ${destination + 1}`)
  }
  const originText = (field: keyof BibDetails) => {
    const origin = edited[field] ? 'user' : origins[field]
    if (origin === 'pdf') return 'From the PDF'
    if (origin === 'bibtex') return 'From BibTeX'
    if (origin === 'user') return 'Edited by you'
    if (origin === 'ai' && aiPage[field]) return `Found by AI on page ${aiPage[field]}`
    return undefined
  }
  const originId = (field: keyof BibDetails) => originText(field) ? `${id}-${field}-origin` : undefined
  const originLine = (field: keyof BibDetails) => originText(field) && <p id={originId(field)} className="m-0 text-caption text-ink-subtle">{originText(field)}</p>
  const textField = (field: Exclude<keyof BibDetails, 'type' | 'authors'>, label: string, hint?: string) => <div className="flex min-w-0 flex-col gap-1">
    <TextField label={label} value={value[field]} onChange={event => change(field, event.target.value)} aria-describedby={originId(field)} hint={hint} error={field === 'citationKey' ? citationKeyError : undefined} />
    {originLine(field)}
  </div>

  return <div className="min-w-0 @container/bibliographic"><div className="flex min-w-0 flex-col gap-6">
    <div className="flex min-w-0 flex-col gap-1">
      <Select label="Type" value={value.type} placeholder="Not set" options={[...sourceTypes]} onChange={event => change('type', event.target.value as BibDetails['type'])} aria-describedby={originId('type')} />
      {originLine('type')}
    </div>
    <div className="flex min-w-0 flex-col gap-2">
      <span id={`${id}-authors`} className="field-label text-ink">Authors</span>
      <ol aria-labelledby={`${id}-authors`} aria-describedby={originId('authors')} className="m-0 flex list-none flex-col gap-2 p-0">
        {value.authors.map((author, index) => <li key={authorKeys[index] ?? `external-${index}`} className="flex min-w-0 items-end gap-2" onKeyDownCapture={event => {
          if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
          event.preventDefault()
          event.stopPropagation()
          focusedAuthorControl.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
          moveAuthor(index, event.key === 'ArrowUp' ? -1 : 1)
        }}>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
            <TextField label="Given" value={author.given} onChange={event => change('authors', value.authors.map((item, position) => position === index ? { ...item, given: event.target.value } : item))} />
            <TextField label="Family" value={author.family} onChange={event => change('authors', value.authors.map((item, position) => position === index ? { ...item, family: event.target.value } : item))} />
          </div>
          <Menu label={`More options for author ${index + 1}`} triggerIcon="more" triggerContext={`author ${index + 1}`} align="end" items={[
            { label: 'Move up', disabled: index === 0, onSelect: () => moveAuthor(index, -1) },
            { label: 'Move down', disabled: index === value.authors.length - 1, onSelect: () => moveAuthor(index, 1) },
            { label: 'Remove', onSelect: () => {
              setAuthorKeys(previous => previous.filter((_, position) => position !== index))
              change('authors', value.authors.filter((_, position) => position !== index))
            } },
          ]} />
        </li>)}
      </ol>
      {originLine('authors')}
      <div><Button type="button" variant="ghost" icon="add" onClick={() => {
        setAuthorKeys(previous => [...previous, nextAuthorKey.current++])
        change('authors', [...value.authors, { given: '', family: '' }])
      }}>Add author</Button></div>
      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>
    </div>
    {textField('year', 'Year')}
    {textField('venue', 'Venue')}
    <div className="grid grid-cols-1 gap-3 bibliographic-wide:grid-cols-3">
      {textField('volume', 'Volume')}
      {textField('issue', 'Issue')}
      {textField('pages', 'Pages')}
    </div>
    {textField('doi', 'DOI')}
    {textField('url', 'URL')}
    {textField('citationKey', 'Citation key', 'Used in your BibTeX exports. Changing it can break existing \\cite commands.')}
  </div></div>
}
