import katex from 'katex'
import { Tooltip } from './Tooltip'
import { Fragment } from 'react'

export type EquationProps = { latex: string; display: 'inline' | 'block' }

export function Equation({ latex, display }: EquationProps) {
  const html = katex.renderToString(latex, {
    displayMode: display === 'block',
    output: 'htmlAndMathml',
    throwOnError: false,
    strict: 'ignore',
    trust: false,
  })
  const content = html.includes('class="katex-error"')
    ? <Tooltip label="Couldn't render this equation"><span tabIndex={0} className="rounded-sm font-mono text-meta text-ink-muted focus-visible:focus-ring">{latex}</span></Tooltip>
    : <span dangerouslySetInnerHTML={{ __html: html }} />
  return display === 'block'
    ? <span className="my-3 block overflow-x-auto overflow-y-hidden py-1 text-center">{content}</span>
    : <span className="align-baseline">{content}</span>
}

export function MathText({ text, highlight }: { text: string; highlight?: { start: number; end: number } }) {
  if (highlight && highlight.start < highlight.end && highlight.start < text.length && highlight.end > 0) {
    const start = Math.max(0, highlight.start)
    const end = Math.min(text.length, highlight.end)
    return <span><MathText text={text.slice(0, start)} /><mark aria-label="Cited passage" className="rounded-xs bg-passage px-1 text-inherit underline decoration-accent decoration-passage underline-offset-passage"><MathText text={text.slice(start, end)} /></mark><MathText text={text.slice(end)} /></span>
  }
  const enrichment = /^(Equation \(page \d+\):)\s*([^\r\n]+)/.exec(text)
  if (enrichment) {
    const labelEnd = enrichment[1].length
    const latexStart = enrichment[0].length - enrichment[2].length
    return <span>{renderPlain(text.slice(0, labelEnd + 1), 0, highlight)}<EquationWithHighlight latex={enrichment[2]} display="block" start={latexStart} highlight={highlight} />{text.slice(enrichment[0].length)}</span>
  }

  const expression = /(\$\$[\s\S]+?\$\$|\\\([\s\S]+?\\\)|\$[^$\n]*?\S\$)/g
  const output = []
  let cursor = 0
  let match: RegExpExecArray | null
  while ((match = expression.exec(text))) {
    if (match.index > cursor) output.push(renderPlain(text.slice(cursor, match.index), cursor, highlight))
    const token = match[0]
    const display = token.startsWith('$$') ? 'block' : 'inline'
    const latex = display === 'block' ? token.slice(2, -2).trim() : token.startsWith('\\(') ? token.slice(2, -2) : token.slice(1, -1)
    output.push(<EquationWithHighlight key={match.index} latex={latex} display={display} start={match.index} end={match.index + token.length} highlight={highlight} />)
    cursor = match.index + token.length
  }
  if (cursor < text.length) output.push(renderPlain(text.slice(cursor), cursor, highlight))
  return <span>{output.map((part, index) => <Fragment key={index}>{part}</Fragment>)}</span>
}

function renderPlain(value: string, offset: number, highlight?: { start: number; end: number }) {
  if (!highlight || highlight.end <= offset || highlight.start >= offset + value.length) return value
  const start = Math.max(0, highlight.start - offset)
  const end = Math.min(value.length, highlight.end - offset)
  return <>{value.slice(0, start)}<mark aria-label="Cited passage" className="rounded-xs bg-passage px-1 text-inherit underline decoration-accent decoration-passage underline-offset-passage">{value.slice(start, end)}</mark>{value.slice(end)}</>
}

function EquationWithHighlight({ latex, display, start, end, highlight }: { latex: string; display: EquationProps['display']; start: number; end?: number; highlight?: { start: number; end: number } }) {
  const isHighlighted = highlight && highlight.start < (end ?? start + latex.length) && highlight.end > start
  const equation = <Equation latex={latex} display={display} />
  return isHighlighted ? <mark aria-label="Cited passage" className="rounded-xs bg-passage px-1 text-inherit underline decoration-accent decoration-passage underline-offset-passage">{equation}</mark> : equation
}
