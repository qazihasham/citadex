/** A chapter title between transcript lines (one per slide in a video). Not a control and never active. */
export function TranscriptChapter({ title }: { title: string }) {
  return <li className="list-none"><h3 className="m-0 truncate px-4 pt-4 text-label font-semibold text-ink">{title}</h3></li>
}
