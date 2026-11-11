import * as React from 'react'
import { cn } from '../../lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return <input type={type} data-slot="input" className={cn('field-control w-full min-w-0 border border-line-strong bg-bg-well text-ink shadow-none outline-none placeholder:text-ink-subtle focus-visible:border-accent disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger focus-visible:aria-invalid:border-danger motion-reduce:transition-none', className)} {...props} />
}

export { Input }
