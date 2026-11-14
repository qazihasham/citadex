/// <reference types="node" />
// @vitest-environment jsdom
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { within } from '@testing-library/react'
import { expect, expectTypeOf, test } from 'vitest'
import type { ThemeValues } from '../../../shared/deck'
import { createTimeline, renderSceneState } from './index'
import { createArtifactThemes } from '../../../main/artifact-themes'
import { openDatabase } from '../../../main/database'

test('renders the edited ink from a user Artifact theme snapshot', () => {
  const directory = mkdtempSync(join(tmpdir(), 'citadex-theme-scene-'))
  const database = openDatabase(join(directory, 'citadex.db'))
  const host = document.createElement('div')
  document.body.append(host)
  try {
    const store = createArtifactThemes(database)
    const theme = store.createTheme('paper', 'User theme')
    store.updateTheme(theme.id, { tokens: { 'at-ink': '#123456' } })
    const snapshot = store.snapshot(theme.id)
    expectTypeOf(snapshot.theme).toExtend<ThemeValues>()
    expectTypeOf(snapshot.theme.portraitTokens).toEqualTypeOf<ThemeValues['portraitTokens']>()

    const timeline = createTimeline({ slides: [
      { id: 'preview', title: 'Theme preview', enterAt: 0, cues: [], bullets: [] },
    ] }, [{ index: 0, startSeconds: 0, endSeconds: 3 }], 'landscape', 'crossfade')
    renderSceneState(host, timeline.stateAt(1), snapshot.theme)

    const scene = within(host).getByRole('region', { name: 'Theme preview' })
    expect(scene.style.getPropertyValue('--at-ink')).toBe('#123456')
  } finally {
    host.remove()
    database.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
