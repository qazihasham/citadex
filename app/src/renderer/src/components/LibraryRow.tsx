import { Icon } from './Icon'
import { Tag } from './Tag'
import { Checkbox } from './Checkbox'
import { Menu, type MenuItem } from './Menu'
import { Badge } from './Badge'
import { Tooltip } from './Tooltip'
import { TruncatedText } from './TruncatedText'
import type { Ref } from 'react'

export type LibraryRowProps = {
  title: string
  icon: 'doc' | 'slides' | 'spreadsheet'
  authors?: string
  year?: string | number
  tags: string[]
  notebookCount: number
  added: Date
  onOpen: () => void
  checked?: boolean
  onCheckedChange?: (checked: boolean, shiftKey: boolean) => void
  actions?: MenuItem[]
  actionsTriggerRef?: Ref<HTMLButtonElement>
  onActionsCloseAutoFocus?: (event: Event) => void
  yourNote?: boolean
  badge?: 'Possible duplicate' | 'Enriching'
  onCompareDuplicate?: () => void
}

export function LibraryRow({ title, icon, authors, year, tags, notebookCount, added, onOpen, checked = false, onCheckedChange, actions, actionsTriggerRef, onActionsCloseAutoFocus, yourNote = false, badge, onCompareDuplicate }: LibraryRowProps) {
  const usage = notebookCount === 0 ? 'In no Notebook' : `Used in ${notebookCount} ${notebookCount === 1 ? 'Notebook' : 'Notebooks'}`
  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(added)
  const meta = [authors, year, usage, `Added ${date}`].filter(part => part != null && part !== '').join(' · ')
  return <div role="row" aria-selected={checked} data-selectable={Boolean(onCheckedChange)} onClick={onOpen} className={`library-row-grid grid min-h-18 min-w-0 items-center gap-3 border-t border-line px-3 py-2 transition-colors duration-press ease-standard first:border-t-0 motion-reduce:transition-none @container/library-row ${checked ? 'bg-selected' : 'fine-hover:bg-hover'}`}>
    {onCheckedChange && <div role="gridcell" onClick={event => { event.stopPropagation(); onCheckedChange(!checked, event.shiftKey) }}><Checkbox className="w-auto px-0" aria-label={`Select ${title}`} checked={checked} /></div>}
    <div role="gridcell"><Icon name={icon} className="text-ink-muted" /></div>
    <div role="gridcell" className="min-w-0">
      <div className="flex min-w-0 items-center gap-1">
        <button type="button" className="block min-w-0 max-w-full rounded-sm text-left text-label text-ink focus-visible:focus-ring"><TruncatedText className="block min-w-0" text={title} /></button>
        {yourNote && <Tooltip label="Your note"><span className="shrink-0"><Icon name="note" size={16} label="Your note" className="text-ink-muted" /></span></Tooltip>}
      </div>
      <p className="m-0 truncate text-meta text-ink-muted">{badge && <>{badge === 'Possible duplicate' && onCompareDuplicate
        ? <button type="button" aria-label="Compare possible duplicate" className="rounded-pill focus-visible:focus-ring" onClick={event => { event.stopPropagation(); onCompareDuplicate() }}><Badge tone="warning">{badge}</Badge></button>
        : <Badge tone={badge === 'Possible duplicate' ? 'warning' : 'neutral'}>{badge}</Badge>}{' · '}</>}{meta}</p>
    </div>
    <div role="gridcell" className="flex min-w-0 items-center gap-2">
      <div className="flex min-w-0 max-w-(--popover-w) items-center gap-2 library-narrow:hidden">
        {tags.slice(0, 2).map(tag => <Tag key={tag}>{tag}</Tag>)}
        {tags.length > 2 && <Tag>{`+${tags.length - 2}`}</Tag>}
      </div>
      {actions && <div className="shrink-0" onClick={event => event.stopPropagation()}><Menu label={`Options for ${title}`} triggerIcon="more" items={actions} align="end" triggerRef={actionsTriggerRef} onCloseAutoFocus={onActionsCloseAutoFocus} /></div>}
    </div>
  </div>
}
