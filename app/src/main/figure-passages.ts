import type { AppDatabase } from './database'
import type { RetrievedPassage } from './retrieval'

/** Figure descriptions guide discovery; only the Source's own words receive citation ids. */
export function prepareFigurePassages(database: AppDatabase, retrieved: RetrievedPassage[]) {
  const passages: RetrievedPassage[] = []
  const hints: RetrievedPassage[] = []
  const captions = new Set<string>()
  function add(passage: RetrievedPassage) {
    if (passage.kind === 'figure-caption' && passage.figureId) {
      const key = `${passage.sourceId}:${passage.figureId}`
      if (captions.has(key)) return
      captions.add(key)
    }
    passages.push(passage)
  }
  for (const passage of retrieved) {
    if (passage.kind !== 'figure-description') { add(passage); continue }
    hints.push(passage)
    if (!passage.figureId) continue
    const caption = database.get("SELECT location_type, location_number, text FROM passages WHERE source_id = ? AND figure_id = ? AND kind = 'figure-caption' ORDER BY rowid LIMIT 1", passage.sourceId, passage.figureId)
    if (caption) add({ sourceId: passage.sourceId, kind: 'figure-caption', figureId: passage.figureId,
      location: { type: caption.location_type as RetrievedPassage['location']['type'], number: Number(caption.location_number) }, text: String(caption.text) })
  }
  return { passages, hints: hints.length ? `\n\nFigure hints (do not cite):\n${hints.map(hint => hint.text).join('\n\n')}` : '' }
}
