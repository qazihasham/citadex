import * as React from 'react'
import { cn } from '../../lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn('field-control min-h-30 w-full min-w-0 resize-y border border-line-strong bg-bg-well py-3 text-ink shadow-none outline-none placeholder:text-ink-subtle focus-visible:border-accent disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger focus-visible:aria-invalid:border-danger motion-reduce:transition-none', className)} {...props} />
}

export { Textarea }
