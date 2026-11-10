import katex from 'katex'
import { Tooltip } from './Tooltip'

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
    ? <div className="my-3 overflow-x-auto overflow-y-hidden py-1 text-center">{content}</div>
    : <span className="align-baseline">{content}</span>
}
