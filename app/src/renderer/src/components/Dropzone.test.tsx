// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { Dropzone } from './Dropzone'

afterEach(cleanup)

test('Dropzone sends accepted files from a drop and browse selection', async () => {
  const user = userEvent.setup()
  const onFiles = vi.fn()
  render(<Dropzone accept=".pdf" onFiles={onFiles} />)
  const zone = screen.getByRole('button', { name: /drag and drop your files/i })
  const accepted = new File(['paper'], 'paper.pdf', { type: 'application/pdf' })
  const rejected = new File(['notes'], 'notes.txt', { type: 'text/plain' })

  fireEvent.drop(zone, { dataTransfer: { files: [accepted, rejected] } })
  expect(onFiles).toHaveBeenLastCalledWith([accepted])

  await user.upload(screen.getByLabelText('Choose files'), [accepted, rejected])
  expect(onFiles).toHaveBeenLastCalledWith([accepted])
})
