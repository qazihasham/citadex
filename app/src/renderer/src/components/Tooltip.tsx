import type { ReactNode } from 'react'
import { Tooltip as ShadcnTooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

type TooltipProps = { label: string; delay?: number; defaultOpen?: boolean; children: ReactNode }

export function Tooltip({ label, delay, defaultOpen, children }: TooltipProps) {
  return <ShadcnTooltip delayDuration={delay} defaultOpen={defaultOpen}>
    <TooltipTrigger asChild>{children}</TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </ShadcnTooltip>
}
