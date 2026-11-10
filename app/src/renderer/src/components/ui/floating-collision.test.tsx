// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'

vi.mock('radix-ui', async () => {
  const React = await import('react')
  const content = ({ children, collisionPadding }: { children?: React.ReactNode; collisionPadding?: number }) =>
    React.createElement('div', { 'data-collision-padding': collisionPadding }, children)
  const pass = ({ children }: { children?: React.ReactNode }) => React.createElement('div', null, children)
  const root = { Root: pass, Trigger: pass, Portal: pass, Content: content }
  return {
    Dialog: { Content: content },
    DropdownMenu: root,
    Popover: { ...root, Anchor: pass },
    HoverCard: root,
    Tooltip: { ...root, Provider: pass },
    Select: { ...root, Value: pass, Icon: pass, Viewport: pass, Item: pass, ItemText: pass, ItemIndicator: pass },
  }
})

import { DropdownMenuContent } from './dropdown-menu'
import { HoverCardContent } from './hover-card'
import { PopoverContent } from './popover'
import { SelectContent } from './select'
import { TooltipContent } from './tooltip'

afterEach(() => {
  cleanup()
  document.documentElement.style.removeProperty('--float-edge')
})

test('floating content uses the numeric window-edge token for collision padding', () => {
  document.documentElement.style.setProperty('--float-edge', '12px')
  render(createElement('div', null,
    createElement(DropdownMenuContent, null, 'Menu'),
    createElement(PopoverContent, null, 'Popover'),
    createElement(HoverCardContent, null, 'Hover card'),
    createElement(TooltipContent, null, 'Tooltip'),
    createElement(SelectContent, null, 'Select'),
  ))

  expect(screen.getAllByText(/^(Menu|Popover|Hover card|Tooltip|Select)$/)).toHaveLength(5)
  expect(document.querySelectorAll('[data-collision-padding="12"]')).toHaveLength(5)
})
