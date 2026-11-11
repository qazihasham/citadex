import { Icon } from './Icon'
import { IconButton } from './IconButton'
import { TruncatedText } from './TruncatedText'
import { useRef } from 'react'
import type { ReactNode } from 'react'
import type { AppIconColor } from './AppIcon'

const colorClasses: Record<Exclude<AppIconColor, 'cobalt' | 'indigo' | 'berry' | 'teal' | 'brick' | 'forest' | 'amber' | 'gold' | 'slate' | 'project-none'>, string> = {
  'project-ruby': 'bg-project-ruby', 'project-copper': 'bg-project-copper', 'project-bronze': 'bg-project-bronze', 'project-moss': 'bg-project-moss', 'project-pine': 'bg-project-pine', 'project-ocean': 'bg-project-ocean', 'project-violet': 'bg-project-violet', 'project-plum': 'bg-project-plum', 'project-wine': 'bg-project-wine', 'project-cocoa': 'bg-project-cocoa',
}
function ProjectArt({ pattern }: { pattern: 'rings' | 'tiles' | 'arches' }) {
  return <svg className="pointer-events-none absolute inset-0 -z-10 size-full text-on-saturated opacity-25" viewBox="0 0 320 212" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {pattern === 'tiles' ? <g transform="rotate(-10 160 90)"><rect x="-30" y="36" width="400" height="88" fill="currentColor" opacity=".25" />{[0, 68, 136, 204, 272].map(x => <rect key={x} x={x} y="52" width="58" height="56" rx="5" fill="none" stroke="currentColor" />)}<circle cx="270" cy="172" r="46" fill="none" stroke="currentColor" strokeWidth=".75" /></g>
      : pattern === 'arches' ? <g fill="none" stroke="currentColor"><path d="M150 214V96a86 86 0 0 1 172 0v118" /><path d="M168 214V100a68 68 0 0 1 136 0v114" strokeWidth=".75" /><rect x="118" y="194" width="236" height="20" fill="currentColor" opacity=".25" /></g>
        : <g fill="none" stroke="currentColor">{[22, 42, 62, 82, 102].map((radius, index) => <circle key={radius} cx="238" cy="92" r={radius} strokeWidth={index > 2 ? .75 : 1.2} strokeDasharray="140 22" transform={`rotate(${index * 110} 238 92)`} />)}<circle cx="238" cy="92" r="8" fill="currentColor" stroke="none" /></g>}
  </svg>
}

type ProjectCardProps = { title: string; count: number; updated?: string; meta?: string; description?: string; color: keyof typeof colorClasses; pattern?: 'rings' | 'tiles' | 'arches'; href: string; onMenu?: () => void; menu?: ReactNode; onOpen?: () => void }
export function ProjectCard({ title, count, updated, meta, description, color, pattern = 'rings', href, onMenu, menu, onOpen }: ProjectCardProps) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  return <article className={`card-press relative isolate flex min-h-52 flex-col justify-between gap-6 overflow-hidden rounded-2xl p-4 pb-5 text-on-saturated transition duration-press ease-citadex motion-reduce:transform-none motion-reduce:transition-none ${colorClasses[color]}`}>
    <ProjectArt pattern={pattern} />
    <div className="absolute inset-0 -z-10 bg-linear-to-t from-bg/80 via-bg/5 to-bg/10" />
    <a ref={linkRef} className="absolute inset-0 z-0 rounded-2xl focus-visible:focus-ring" href={href} aria-label={`Open project ${title}`} onClick={(event) => { if (onOpen) { event.preventDefault(); onOpen() } }} />
    <div className="pointer-events-none relative z-1 flex min-h-10 items-center justify-between gap-3">
      <span className="inline-flex min-h-8 items-center gap-2 rounded-pill bg-on-saturated/15 px-3 text-meta font-semibold text-on-saturated"><Icon name="book" size={16} />{count} {count === 1 ? 'notebook' : 'notebooks'}</span>
  {menu ? <div className="pointer-events-auto relative z-1 -mr-2">{menu}</div> : <IconButton className="pointer-events-auto relative z-1 -mr-2 text-on-saturated" icon="more" label="More options" context={title} onClick={onMenu} />}
    </div>
    <div className="pointer-events-none relative z-1 min-w-0">
      <TruncatedText as="h3" className="m-0 mb-1 text-project-title font-semibold" text={title} lines={2} onClick={() => linkRef.current?.click()} />
      {description && <p className="m-0 mb-2 line-clamp-2 text-meta text-on-saturated/85">{description}</p>}
      {(meta || updated) && <p className="m-0 text-meta text-on-saturated/80">{meta ?? `Updated ${updated}`}</p>}
    </div>
  </article>
}
