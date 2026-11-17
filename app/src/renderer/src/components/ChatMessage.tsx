import { useState, type ReactNode } from 'react'
import { Button } from './Button'
import { CitationChip, type Citation } from './CitationChip'
import { Icon } from './Icon'
import { Spinner } from './Spinner'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible'

export type ChatUnit = { text: string; citations?: Citation[]; paragraphBreak?: boolean }
export type RemovedUnit = { text: string; reason: string }
export type ChatStep = { label: string; status: 'pending' | 'running' | 'done' }

type QuestionProps = { role: 'question'; text: string }
type AnswerProps = {
  role: 'answer'
  state: 'waiting' | 'steps' | 'done' | 'failed'
  steps?: ChatStep[]
  units?: ChatUnit[]
  removed?: RemovedUnit[]
  defaultRemovedOpen?: boolean
  waitingFor?: string
  error?: string
  onRetry?: () => void
  onOpen?: (citation: Citation) => void
  actions?: ReactNode
}

type ChatMessageProps = QuestionProps | AnswerProps

export function ChatMessage(props: ChatMessageProps) {
  const [removedOpen, setRemovedOpen] = useState(props.role === 'answer' ? props.defaultRemovedOpen ?? false : false)
  if (props.role === 'question') return <article aria-label="Question" className="flex justify-end">
    <p className="m-0 max-w-4/5 rounded-xl bg-surface-2 px-4 py-3 text-body text-ink">{props.text}</p>
  </article>

  const busy = props.state === 'waiting' || props.state === 'steps'
  const citationCount = props.units?.reduce((count, unit) => count + (unit.citations?.length ?? 0), 0) ?? 0
  const announcements = props.state === 'steps'
    ? props.steps?.filter(step => step.status === 'running').map(step => step.label).join('. ')
    : props.state === 'done' ? `Answer ready, ${citationCount} citations` : undefined

  return <article aria-label="Answer" aria-busy={busy || undefined} className="flex w-full max-w-measure flex-col gap-4 text-body-lg text-ink">
    {props.state === 'waiting' && <div className="flex items-center gap-2 text-label text-ink-muted"><Spinner size={16} />{props.waitingFor ?? 'Waiting for the podcast to finish its current step'}</div>}
    {props.state === 'steps' && <>
      <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Answer steps">
        {props.steps?.map((step, index) => <li key={`${step.label}-${index}`} aria-current={step.status === 'running' ? 'step' : undefined} className={`flex items-center gap-2 text-label ${step.status === 'running' ? 'text-ink' : 'text-ink-muted'}`}>
          {step.status === 'running' ? <span className="step-state-motion"><Spinner size={16} /></span> : step.status === 'done' ? <span className="step-state-motion"><Icon name="check" size={16} /></span> : <Icon name="pending" size={16} className="text-ink-subtle" />}
          {step.label}
        </li>)}
      </ol>
      <span className="sr-only" aria-live="polite" aria-atomic="true">{announcements}</span>
    </>}
    {props.state === 'done' && <>
      <div className="answer-ready-motion flex flex-col gap-4" aria-live="polite" aria-atomic="true">
        {groupUnits(props.units ?? []).map((paragraph, paragraphIndex) => <p key={paragraphIndex} className="m-0">
          {paragraph.map((unit, unitIndex) => <span key={unitIndex}><span>{unit.text}</span>{unit.citations?.map(citation => <span key={citation.id ?? `${citation.n}-${citation.sourceTitle}-${citation.page}`} className="ml-1 inline-flex"><CitationChip citation={citation} onOpen={props.onOpen ?? (() => {})} /></span>)}</span>)}
        </p>)}
      </div>
      <span className="sr-only" aria-live="polite" aria-atomic="true">{announcements}</span>
      {props.removed && props.removed.length > 0 && <Collapsible open={removedOpen} onOpenChange={setRemovedOpen}>
        <CollapsibleTrigger asChild>
          <button type="button" aria-expanded={removedOpen} className="flex min-h-8 items-center gap-2 rounded-sm text-left text-meta text-ink-muted fine-hover:text-ink focus-visible:focus-ring motion-reduce:transition-none">
            <Icon name="chevron-right" size={16} className={`transition-transform duration-press ease-citadex ${removedOpen ? 'rotate-90' : ''} motion-reduce:transition-none`} />
            {props.removed.length} {props.removed.length === 1 ? 'sentence' : 'sentences'} removed: not supported by your Sources
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="m-0 flex list-none flex-col gap-2 pl-6 pt-2 text-meta text-ink-muted">
            {props.removed.map((unit, index) => <li key={index}><span>{unit.text}</span><span className="text-ink-subtle"> · {unit.reason}</span></li>)}
          </ul>
        </CollapsibleContent>
      </Collapsible>}
      {props.actions && <div className="flex flex-wrap items-center gap-2 pt-3">{props.actions}</div>}
    </>}
    {props.state === 'failed' && <div className="flex flex-col items-start gap-3 text-body text-ink">
      <p className="m-0">{props.error ?? 'The answer could not be prepared.'}</p>
      <Button variant="tonal" icon="retry" onClick={props.onRetry}>Try again</Button>
    </div>}
  </article>
}

function groupUnits(units: ChatUnit[]): ChatUnit[][] {
  const paragraphs: ChatUnit[][] = []
  for (const unit of units) {
    if (!paragraphs.length || unit.paragraphBreak) paragraphs.push([])
    paragraphs[paragraphs.length - 1].push(unit)
  }
  return paragraphs
}
