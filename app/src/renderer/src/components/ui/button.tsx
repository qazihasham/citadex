import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-pill font-sans text-label font-medium transition duration-press ease-citadex active:press-scale motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-on-primary hover:bg-primary-hover',
        tonal: 'bg-surface-2 text-ink hover:bg-surface-3',
        ghost: 'bg-transparent text-ink hover:bg-hover',
        danger: 'bg-danger-fill text-on-primary',
      },
      size: {
        sm: 'min-h-9 px-3 text-meta',
        md: 'min-h-10 px-4',
        lg: 'min-h-12 px-6 font-semibold',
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
