import { expect, test } from 'vitest'
import { createWindowOptions } from './window-options'

test('the Citadex Notebook window isolates and sandboxes the renderer', () => {
  const options = createWindowOptions('C:/Citadex/out/preload/index.js')

  expect(options.webPreferences).toEqual({
    preload: 'C:/Citadex/out/preload/index.js',
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
  })
})
