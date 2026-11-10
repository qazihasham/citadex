import { Badge } from './Badge'
import { Dialog } from './Dialog'
import { Button } from './Button'
import type { BibDetails } from './DetailsFields'

export type ComparedSource = {
  title: string
  details: BibDetails
  notebooks: string[]
  added: Date
}
export type DuplicateCompareProps = {
  open: boolean
  older: ComparedSource
  newer: ComparedSource
  onClose: () => void
  onKeepBoth: () => void
  onReplace: () => void
}

export function DuplicateCompare({ open, older, newer, onClose, onKeepBoth, onReplace }: DuplicateCompareProps) {
  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const authors = (source: ComparedSource) => source.details.authors.map(author => [author.given, author.family].filter(Boolean).join(' ')).filter(Boolean).join(', ')
  const rows = [
    { label: 'Title', older: older.title, newer: newer.title },
    { label: 'Authors', older: authors(older), newer: authors(newer) },
    ...(['year', 'venue', 'doi', 'pages'] as const).map(field => ({
      label: field === 'doi' ? 'DOI' : field[0].toUpperCase() + field.slice(1), older: older.details[field], newer: newer.details[field],
    })),
    { label: 'Notebooks', older: older.notebooks.join(', '), newer: newer.notebooks.join(', ') },
    { label: 'Added', older: date.format(older.added), newer: date.format(newer.added) },
  ]

  return <Dialog size="lg" open={open} title="Possible duplicate" onClose={onClose} footer={<>
    <Button variant="ghost" data-autofocus onClick={onClose}>Cancel</Button>
    <Button variant="tonal" onClick={onKeepBoth}>Keep both</Button>
    <Button variant="danger" onClick={onReplace}>Replace</Button>
    <p className="m-0 w-full text-meta text-ink-subtle">The new Source takes over {older.notebooks.length} {older.notebooks.length === 1 ? 'Notebook' : 'Notebooks'}. The older one goes to Trash.</p>
  </>}>
    <div className="min-w-0 @container/bibliographic">
      <table className="block w-full table-fixed border-collapse bibliographic-wide:table">
        <caption className="sr-only">Comparison of the two Sources</caption>
        <thead className="sr-only bibliographic-wide:not-sr-only bibliographic-wide:table-header-group">
          <tr><td /><th scope="col" className="px-3 pb-3 text-left text-meta font-medium text-ink-muted">Already in Library</th><th scope="col" className="px-3 pb-3 text-left text-meta font-medium text-ink-muted">New</th></tr>
        </thead>
        <tbody className="block bibliographic-wide:table-row-group">
          {rows.map(row => {
            const differs = row.older !== row.newer
            const valueClasses = `block min-w-0 py-1 text-body wrap-anywhere bibliographic-wide:table-cell bibliographic-wide:px-3 bibliographic-wide:py-3 ${differs ? 'font-medium text-ink' : 'text-ink-muted'}`
            return <tr key={row.label} className="block border-b border-line py-3 bibliographic-wide:table-row bibliographic-wide:py-0">
              <th scope="row" className="block py-1 text-left align-top text-meta font-normal text-ink-muted bibliographic-wide:table-cell bibliographic-wide:py-3"><span className="flex flex-wrap items-center gap-2">{row.label}{differs && <> <Badge>Differs</Badge></>}</span></th>
              <td className={valueClasses}><span className="bibliographic-wide:hidden">Already in Library: </span>{row.older || '—'}</td>
              <td className={valueClasses}><span className="bibliographic-wide:hidden">New: </span>{row.newer || '—'}</td>
            </tr>
          })}
        </tbody>
      </table>
    </div>
  </Dialog>
}
