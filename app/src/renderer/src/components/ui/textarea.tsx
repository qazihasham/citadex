import * as React from 'react'
import { cn } from '../../lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn('min-h-30 w-full min-w-0 resize-y rounded-md border border-line-strong bg-bg-well px-4 py-3 text-body leading-relaxed text-ink shadow-none outline-none placeholder:text-ink-subtle focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger motion-reduce:transition-none', className)} {...props} />
}

export { Textarea }
