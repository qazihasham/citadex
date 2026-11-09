import * as React from 'react'
import { cn } from '../../lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn('min-h-30 w-full min-w-0 resize-y rounded-md border border-line-strong bg-bg-well px-4 py-3 text-body text-ink shadow-none outline-none placeholder:text-ink-subtle focus-visible:border-accent focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger motion-reduce:transition-none', className)} {...props} />
}

export { Textarea }
