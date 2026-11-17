import { useState, type ReactNode } from 'react'
import { Tooltip as ShadcnTooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

type TooltipProps = { label: ReactNode; delay?: number; defaultOpen?: boolean; open?: boolean; onOpenChange?: (open: boolean) => void; disabled?: boolean; children: ReactNode }

export function Tooltip({ label, delay, defaultOpen, open, onOpenChange, disabled = false, children }: TooltipProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen ?? false)
  const current = (open ?? internalOpen) && !disabled
  return <ShadcnTooltip delayDuration={delay} open={current} onOpenChange={next => { setInternalOpen(next); onOpenChange?.(next) }}>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </ShadcnTooltip>
}
