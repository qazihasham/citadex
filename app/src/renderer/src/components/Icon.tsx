import {
  ArrowLeft, Check, ChevronDown, ChevronRight, CircleX, Ellipsis, Image, PanelLeft, PanelRight,
  LoaderCircle, Pause, Pencil, Play, Plus, Settings, Square, Trash2, TriangleAlert, X,
  type LucideIcon,
} from 'lucide-react'

export const ICON_NAMES = ['plus', 'close', 'check', 'chevron-down', 'chevron-right', 'more', 'play', 'pause', 'stop', 'add', 'edit', 'img', 'trash', 'panel-left', 'panel-right', 'alert-triangle', 'x-circle', 'settings', 'arrow-left', 'loader'] as const
export type IconName = typeof ICON_NAMES[number]

const icons: Record<IconName, LucideIcon> = {
  add: Plus, plus: Plus, 'alert-triangle': TriangleAlert, 'arrow-left': ArrowLeft, check: Check,
  'chevron-down': ChevronDown, 'chevron-right': ChevronRight, close: X, edit: Pencil, img: Image,
  more: Ellipsis, 'panel-left': PanelLeft, 'panel-right': PanelRight, pause: Pause, play: Play,
  settings: Settings, stop: Square, trash: Trash2, 'x-circle': CircleX, loader: LoaderCircle,
}

type IconProps = { name: IconName; size?: 16 | 18 | 20 | 24; label?: string; className?: string }

export function Icon({ name, size = 20, label, className }: IconProps) {
  const LucideIcon = icons[name]
  return <LucideIcon className={['block', 'shrink-0', 'cx-ic', className].filter(Boolean).join(' ')} size={size} strokeWidth={1.75} absoluteStrokeWidth={false} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}
