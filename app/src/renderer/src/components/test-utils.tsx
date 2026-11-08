import type { ReactNode } from 'react'
import { render } from '@testing-library/react'
import { TooltipProvider } from './ui/tooltip'

export function renderWithTooltipProvider(ui: ReactNode) {
  return render(ui, { wrapper: ({ children }) => <TooltipProvider>{children}</TooltipProvider> })
}
