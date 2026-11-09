// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ToastProvider, useToast } from './Toast'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function ToastTrigger({ onAction }: { onAction: () => void }) {
  const { showToast } = useToast()
  return <button onClick={() => showToast({ message: 'Saved to notes', action: 'Undo', onAction })}>Save note</button>
}

test('ToastProvider shows a toast, runs its action, and dismisses after its duration', async () => {
  vi.useFakeTimers()
  const onAction = vi.fn()
  render(<ToastProvider><ToastTrigger onAction={onAction} /></ToastProvider>)
  fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
  expect(screen.getByText('Saved to notes')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(onAction).toHaveBeenCalledOnce()

  fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
  act(() => { vi.advanceTimersByTime(2800) })
  expect(screen.queryByText('Saved to notes')).toBeNull()
})
