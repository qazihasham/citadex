import type { ReactNode } from 'react'
import { useRef } from 'react'
import type { AppIconColor } from './AppIcon'
import { AppIcon } from './AppIcon'
import { IconButton } from './IconButton'
import { TruncatedText } from './TruncatedText'
import { Tag } from './Tag'
import type { IconName } from './Icon'

type NotebookCardProps = { title: string; meta: string; tags?: string[]; icon?: IconName; color?: AppIconColor; href: string; onMenu?: () => void; menu?: ReactNode; onOpen?: () => void }

export function NotebookCard({ title, meta, tags = [], icon = 'notebook', color = 'project-none', href, onMenu, menu, onOpen }: NotebookCardProps) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  return <article className="card-press relative flex min-h-44 flex-col justify-between gap-6 rounded-2xl border border-line bg-surface-1 p-5 transition duration-press ease-citadex motion-reduce:transform-none motion-reduce:transition-none">
    <a ref={linkRef} className="absolute inset-0 z-0 rounded-2xl focus-visible:focus-ring" href={href} aria-label={`Open ${title}`} onClick={(event) => { if (onOpen) { event.preventDefault(); onOpen() } }} />
    <div className="pointer-events-none relative z-1 flex items-center justify-between">
      <AppIcon icon={icon} color={color} />
  {menu ? <div className="pointer-events-auto relative z-1 -mr-2">{menu}</div> : <IconButton className="pointer-events-auto relative z-1 -mr-2" icon="more" label="More options" context={title} onClick={onMenu} />}
    </div>
    <div className="relative z-1 pointer-events-none min-w-0">
      <TruncatedText as="h3" className="m-0 mb-1 text-card-title font-medium text-ink" text={title} lines={2} onClick={() => linkRef.current?.click()} />
      <p className="m-0 text-label text-ink-subtle">{meta}</p>
      {tags.length > 0 && <div className="mt-3 flex min-w-0 flex-wrap gap-2">{tags.map(tag => <Tag key={tag}>{tag}</Tag>)}</div>}
    </div>
  </article>
}
