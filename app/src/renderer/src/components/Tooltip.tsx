import type { ReactNode } from 'react'
import { Tooltip as ShadcnTooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

type TooltipProps = { label: ReactNode; delay?: number; defaultOpen?: boolean; open?: boolean; onOpenChange?: (open: boolean) => void; children: ReactNode }

export function Tooltip({ label, delay, defaultOpen, open, onOpenChange, children }: TooltipProps) {
  return <ShadcnTooltip delayDuration={delay} defaultOpen={defaultOpen} open={open} onOpenChange={onOpenChange}>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </ShadcnTooltip>
}
