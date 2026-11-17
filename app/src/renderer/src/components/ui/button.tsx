import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-pill font-sans text-label font-medium transition duration-press ease-citadex active:press-scale motion-reduce:transform-none motion-reduce:transition-none focus-visible:focus-ring disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:active:transform-none',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-on-primary fine-hover:bg-primary-hover',
        tonal: 'bg-surface-2 text-ink fine-hover:bg-surface-3',
        ghost: 'bg-transparent text-ink fine-hover:bg-hover',
        danger: 'bg-danger-fill text-on-primary',
        warning: 'bg-warning-soft text-warning',
      },
      size: {
        sm: 'min-h-control-sm px-3 text-meta',
        md: 'min-h-control-md px-4',
        lg: 'min-h-control-lg px-6 font-semibold',
      },
    },
    defaultVariants: { variant: 'tonal', size: 'md' },
  },
)

function Button({ className, variant, size, asChild = false, ...props }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'button'
  return <Component data-slot="button" data-variant={variant ?? 'tonal'} data-size={size ?? 'md'} className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
