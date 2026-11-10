import {
  ArrowLeft, BookOpen, Check, CircleCheck, ChevronDown, ChevronRight, ChevronUp, CircleX, Ellipsis, FileSpreadsheet, FileSymlink, FileText, Image, NotebookPen, NotebookText, PanelLeft, PanelRight,
  ArrowUp, CircleDashed, LoaderCircle, Pause, Pencil, Play, Plus, Presentation, RefreshCw, Scissors, Search, Settings, Square, Trash2, TriangleAlert, Upload, X, ZoomIn, ZoomOut,
  Bold, Italic, Link, Heading, Quote, type LucideIcon,
} from 'lucide-react'

export const ICON_NAMES = ['plus', 'close', 'check', 'check-circle', 'chevron-down', 'chevron-right', 'chevron-up', 'more', 'play', 'pause', 'stop', 'add', 'edit', 'img', 'trash', 'panel-left', 'panel-right', 'alert-triangle', 'x-circle', 'settings', 'arrow-left', 'arrow-up', 'loader', 'notebook', 'note', 'book', 'search', 'doc', 'slides', 'spreadsheet', 'notebook-only', 'retry', 'upload', 'pending', 'scissors', 'zoom-in', 'zoom-out', 'bold', 'italic', 'link', 'heading', 'quote'] as const
export type IconName = typeof ICON_NAMES[number]

const icons: Record<IconName, LucideIcon> = {
  bold: Bold, italic: Italic, link: Link, heading: Heading, quote: Quote,
  add: Plus, plus: Plus, 'alert-triangle': TriangleAlert, 'arrow-left': ArrowLeft, 'arrow-up': ArrowUp, check: Check, 'check-circle': CircleCheck,
  'chevron-down': ChevronDown, 'chevron-right': ChevronRight, close: X, edit: Pencil, img: Image,
  'chevron-up': ChevronUp, 'zoom-in': ZoomIn, 'zoom-out': ZoomOut,
  more: Ellipsis, 'panel-left': PanelLeft, 'panel-right': PanelRight, pause: Pause, play: Play, scissors: Scissors,
  settings: Settings, stop: Square, trash: Trash2, 'x-circle': CircleX, loader: LoaderCircle,
  pending: CircleDashed,
  notebook: NotebookText, note: NotebookPen, book: BookOpen, search: Search, doc: FileText, slides: Presentation,
  spreadsheet: FileSpreadsheet, 'notebook-only': FileSymlink, retry: RefreshCw, upload: Upload,
}

type IconProps = { name: IconName; size?: 16 | 18 | 20 | 24 | 'menu'; label?: string; className?: string }

const sizeClasses = { 16: 'size-4', 18: 'size-icon', 20: 'size-5', 24: 'size-6', menu: 'size-menu-icon' } as const

export function Icon({ name, size = 20, label, className }: IconProps) {
  const LucideIcon = icons[name]
  return <LucideIcon className={['block', 'shrink-0', sizeClasses[size], className].filter(Boolean).join(' ')} size="100%" strokeWidth="var(--icon-stroke)" absoluteStrokeWidth={false} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />
}
