import * as React from 'react'
import { Checkbox as CheckboxPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'
import { Icon } from '../Icon'

function CheckboxPrimitiveRoot({ className, children, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return <CheckboxPrimitive.Root data-slot="checkbox" className={cn('checkbox-root-state flex w-full shrink-0 items-center gap-3 rounded-md border-0 bg-transparent p-0 text-ink outline-none transition-colors duration-press ease-citadex focus-visible:focus-ring disabled:cursor-not-allowed motion-reduce:transition-none', className)} {...props}>
    <span data-slot="checkbox-box" className="grid size-5 shrink-0 place-items-center rounded-xs border border-line-focus bg-transparent text-accent-ink">
      <CheckboxPrimitive.Indicator forceMount className="checkbox-indicator-motion grid place-items-center">
        {props.checked === 'indeterminate' ? <span className="text-label">−</span> : <Icon name="check" size={16} />}
      </CheckboxPrimitive.Indicator>
    </span>
    {children}
  </CheckboxPrimitive.Root>
}

export { CheckboxPrimitiveRoot }
