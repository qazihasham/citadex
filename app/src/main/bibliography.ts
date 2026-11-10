import type { AppDatabase } from './database'

export const bibliographicFields = ['type', 'authors', 'year', 'venue', 'volume', 'issue', 'pages', 'doi', 'url', 'citationKey'] as const
export type BibliographicField = typeof bibliographicFields[number]
export type BibliographicType = 'article' | 'conference paper' | 'book' | 'chapter' | 'thesis' | 'report' | 'preprint' | 'other'
export type BibliographicOrigin = 'user' | 'bibtex' | 'pdf' | 'ai'
export interface BibliographicFields {
  type: BibliographicType | ''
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
export type BibliographicFieldsPartial = Partial<BibliographicFields>
export interface BibliographicDetails {
  fields: BibliographicFields
  origins: Partial<Record<BibliographicField, BibliographicOrigin>>
  aiPages: Partial<Record<BibliographicField, 1 | 2>>
}
export interface PdfMetadata {
  info?: { Title?: string; Author?: string; Subject?: string; Keywords?: string }
  metadata?: Record<string, string | undefined>
  pageTexts: string[]
}
export type PdfMetadataReader = (data: Uint8Array) => Promise<PdfMetadata>

const emptyFields = (): BibliographicFields => ({ type: '', authors: [], year: '', venue: '', volume: '', issue: '', pages: '', doi: '', url: '', citationKey: '' })
const ranks: Record<BibliographicOrigin | 'none', number> = { none: 0, ai: 1, pdf: 2, bibtex: 3, user: 4 }

export function createBibliography(database: AppDatabase) {
  function details(sourceId: string, defaultType: BibliographicType | '' = ''): BibliographicDetails {
    if (!database.get('SELECT id FROM sources WHERE id = ?', sourceId)) throw new Error('Source not found')
    const row = database.get('SELECT data FROM source_details WHERE source_id = ?', sourceId)
    if (!row) return save(sourceId, { fields: { ...emptyFields(), type: defaultType }, origins: {}, aiPages: {} })
    return JSON.parse(row.data as string) as BibliographicDetails
  }
  function save(sourceId: string, value: BibliographicDetails): BibliographicDetails {
    database.run('INSERT INTO source_details (source_id, data) VALUES (?, ?) ON CONFLICT(source_id) DO UPDATE SET data = excluded.data', sourceId, JSON.stringify(value))
    return value
  }
  function setDetails(sourceId: string, partial: BibliographicFieldsPartial, defaultType: BibliographicType | '' = ''): BibliographicDetails {
    const current = details(sourceId, defaultType)
    for (const field of bibliographicFields) {
      if (!(field in partial) || partial[field] === undefined) continue
      current.fields[field] = partial[field] as never
      current.origins[field] = 'user'
      delete current.aiPages[field]
    }
    return save(sourceId, current)
  }
  function fill(sourceId: string, partial: BibliographicFieldsPartial, origin: BibliographicOrigin, defaultType: BibliographicType | '' = '', aiPage?: 1 | 2): BibliographicDetails {
    const current = details(sourceId, defaultType)
    for (const field of bibliographicFields) {
      if (!(field in partial) || partial[field] === undefined) continue
      if (ranks[current.origins[field] ?? 'none'] >= ranks[origin]) continue
      current.fields[field] = partial[field] as never
      current.origins[field] = origin
      if (origin === 'ai' && aiPage) current.aiPages[field] = aiPage
      else delete current.aiPages[field]
    }
    return save(sourceId, current)
  }
  return { details, setDetails, fill }
}

export const pdfMetadataReader: PdfMetadataReader = async data => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const loadingTask = pdfjs.getDocument({ data })
  const document = await loadingTask.promise
  try {
    const metadata = await document.getMetadata()
    const xmp = metadata.metadata
    const read = (key: string): string | undefined => {
      const value = xmp?.get(key)
      return typeof value === 'string' ? value : Array.isArray(value) ? value.map(item => typeof item === 'string' ? item : '').filter(Boolean).join('; ') : undefined
    }
    const pageTexts: string[] = []
    for (let pageNumber = 1; pageNumber <= Math.min(document.numPages, 2); pageNumber++) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      pageTexts.push(content.items.map(item => 'str' in item ? item.str : '').join(' '))
    }
    return { info: metadata.info, metadata: {
      creator: read('dc:creator'),
      doi: read('prism:doi'), publicationName: read('prism:publicationName'), volume: read('prism:volume'), number: read('prism:number'),
      startingPage: read('prism:startingPage'), endingPage: read('prism:endingPage'), coverDate: read('prism:coverDate'), createDate: read('xmp:CreateDate'),
    }, pageTexts }
  } finally { await loadingTask.destroy() }
}
