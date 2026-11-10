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
const titleStopWords = new Set(['a', 'an', 'the', 'on', 'of', 'and', 'for', 'in', 'to', 'with'])

function asciiWords(value: string): string[] {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? []
}

function citationBase(fields: BibliographicFields, title: string): string {
  const authors = fields.authors
  const family = authors[0]?.family ?? ''
  const surnameWords = asciiWords(family)
  while (surnameWords.length && ['van', 'der', 'de', 'von'].includes(surnameWords[0])) surnameWords.shift()
  const authorPart = surnameWords.join('')
  const titleWords = asciiWords(title).filter(word => !titleStopWords.has(word))
  const titlePart = titleWords.slice(0, authorPart ? 1 : 2).join('')
  return `${authorPart}${asciiWords(fields.year).join('')}${titlePart}`
}

function escapeBibtex(value: string): string {
  return value.replace(/[{}&%$#_]/g, character => `\\${character}`)
}

function bibtexEntryType(type: BibliographicType | ''): string {
  return ({ article: 'article', 'conference paper': 'inproceedings', book: 'book', chapter: 'incollection', thesis: 'phdthesis', report: 'techreport', preprint: 'misc', other: 'misc', '': 'misc' })[type]
}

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
  function generateCitationKey(sourceId: string, fields: BibliographicFields, origin: BibliographicOrigin): void {
    if (fields.citationKey || (!fields.authors.length && !database.get('SELECT title FROM sources WHERE id = ?', sourceId))) return
    const source = database.get('SELECT title FROM sources WHERE id = ?', sourceId)
    const title = (source?.title as string | undefined) ?? ''
    const base = citationBase(fields, title)
    if (!base) return
    let citationKey = base
    let suffix = 0
    const hasConflict = (candidate: string) => database.all('SELECT source_id, data FROM source_details WHERE source_id <> ?', sourceId)
      .some(row => ((JSON.parse(row.data as string) as BibliographicDetails).fields.citationKey ?? '').toLocaleLowerCase() === candidate.toLocaleLowerCase())
    while (hasConflict(citationKey)) {
      let ordinal = suffix++
      let ending = ''
      do {
        ending = String.fromCharCode(97 + ordinal % 26) + ending
        ordinal = Math.floor(ordinal / 26) - 1
      } while (ordinal >= 0)
      citationKey = `${base}${ending}`
    }
    fields.citationKey = citationKey
    const current = details(sourceId)
    current.fields.citationKey = citationKey
    current.origins.citationKey = origin
    save(sourceId, current)
  }
  function setDetails(sourceId: string, partial: BibliographicFieldsPartial, defaultType: BibliographicType | '' = ''): BibliographicDetails {
    const current = details(sourceId, defaultType)
    if (partial.citationKey !== undefined && partial.citationKey.trim()) {
      const conflict = database.all('SELECT d.data, s.title FROM source_details d JOIN sources s ON s.id = d.source_id WHERE d.source_id <> ?', sourceId)
        .find(row => ((JSON.parse(row.data as string) as BibliographicDetails).fields.citationKey ?? '').toLocaleLowerCase() === partial.citationKey!.toLocaleLowerCase())
      if (conflict) throw new Error(`That Citation key is already used by ${conflict.title as string}`)
    }
    for (const field of bibliographicFields) {
      if (!(field in partial) || partial[field] === undefined) continue
      current.fields[field] = partial[field] as never
      current.origins[field] = 'user'
      delete current.aiPages[field]
    }
    if (!current.fields.citationKey) {
      generateCitationKey(sourceId, current.fields, 'user')
      if (current.fields.citationKey) current.origins.citationKey = 'user'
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
    if (!current.fields.citationKey) {
      generateCitationKey(sourceId, current.fields, origin)
      if (current.fields.citationKey) current.origins.citationKey = origin
    }
    return save(sourceId, current)
  }
  function exportBibtex(sourceIds: string[]): string {
    return sourceIds.map(sourceId => {
      const source = database.get('SELECT title, ai_title, type FROM sources WHERE id = ?', sourceId)
      if (!source) throw new Error('Source not found')
      const bibliographic = details(sourceId)
      const fields = bibliographic.fields
      if (!fields.citationKey) {
        const origin = bibliographic.origins.authors ?? bibliographic.origins.year ?? bibliographic.origins.venue
          ?? (source.ai_title ? 'ai' : source.type === 'pdf' ? 'pdf' : 'user')
        generateCitationKey(sourceId, fields, origin)
        if (fields.citationKey) bibliographic.origins.citationKey = origin
        save(sourceId, bibliographic)
      }
      const venueField = fields.type === 'article' ? 'journal' : fields.type === 'conference paper' || fields.type === 'chapter' ? 'booktitle' : ''
      const values: [string, string][] = []
      if (fields.authors.length) values.push(['author', fields.authors.map(author => `${author.family}${author.given ? `, ${author.given}` : ''}`).map(escapeBibtex).join(' and ')])
      values.push(['title', escapeBibtex(source.title as string)])
      if (fields.year) values.push(['year', escapeBibtex(fields.year)])
      if (venueField && fields.venue) values.push([venueField, escapeBibtex(fields.venue)])
      if (fields.volume) values.push(['volume', escapeBibtex(fields.volume)])
      if (fields.issue) values.push(['number', escapeBibtex(fields.issue)])
      if (fields.pages) values.push(['pages', escapeBibtex(fields.pages.replace(/\s*[-–—]{1,2}\s*/g, '--'))])
      if (fields.doi) values.push(['doi', escapeBibtex(fields.doi)])
      if (fields.url) values.push(['url', escapeBibtex(fields.url)])
      if (fields.type === 'preprint') values.push(['note', 'Preprint'])
      const body = values.map(([field, value]) => `  ${field} = ${field === 'title' ? `{{${value}}}` : `{${value}}`}`).join(',\n')
      return `@${bibtexEntryType(fields.type)}{${fields.citationKey},\n${body}\n}`
    }).join('\n\n')
  }
  return { details, setDetails, fill, exportBibtex }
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
