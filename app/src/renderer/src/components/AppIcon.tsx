import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export type AppIconColor = 'cobalt' | 'indigo' | 'berry' | 'teal' | 'brick' | 'forest' | 'amber' | 'gold' | 'slate' | 'project-ruby' | 'project-copper' | 'project-bronze' | 'project-moss' | 'project-pine' | 'project-ocean' | 'project-violet' | 'project-plum' | 'project-wine' | 'project-cocoa' | 'project-none'
export const appIconColorClasses: Record<AppIconColor, string> = {
  cobalt: 'bg-cobalt', indigo: 'bg-indigo', berry: 'bg-berry', teal: 'bg-teal', brick: 'bg-brick', forest: 'bg-forest', amber: 'bg-amber', gold: 'bg-gold', slate: 'bg-slate',
  'project-ruby': 'bg-project-ruby', 'project-copper': 'bg-project-copper', 'project-bronze': 'bg-project-bronze', 'project-moss': 'bg-project-moss', 'project-pine': 'bg-project-pine', 'project-ocean': 'bg-project-ocean', 'project-violet': 'bg-project-violet', 'project-plum': 'bg-project-plum', 'project-wine': 'bg-project-wine', 'project-cocoa': 'bg-project-cocoa', 'project-none': 'bg-project-none',
}
const sizeClasses = { sm: 'size-7 rounded-sm', md: 'size-12 rounded-md', lg: 'size-14 rounded-lg' } as const
type AppIconProps = { icon?: IconName; color?: AppIconColor; size?: keyof typeof sizeClasses; label?: string; children?: ReactNode; className?: string }

export function AppIcon({ icon = 'notebook', color = 'cobalt', size = 'md', label, children, className = '' }: AppIconProps) {
  return <span className={`inline-grid shrink-0 place-items-center text-on-saturated shadow-tile ${appIconColorClasses[color]} ${sizeClasses[size]} ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    {children ?? <Icon name={icon} size={size === 'sm' ? 16 : 24} className="stroke-strong" />}
  </span>
}
