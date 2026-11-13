import { describe, expect, it } from 'vitest';
import { buildPresenterSheet } from '../src/presenter-sheet';

describe('buildPresenterSheet', () => {
  it('shuffles finalists with a fixed seed and keeps the key aligned with player labels', () => {
    const sheet = buildPresenterSheet([
      { model: 'higgs-v3-q8_0', audioPath: 'higgs-v3-q8_0/presenter.wav' },
      { model: 'ming-3.0-0.5b', audioPath: 'ming-3.0-0.5b/presenter.wav' },
      { model: 'voxcpm2', audioPath: 'voxcpm2/presenter.wav' },
    ], 197);

    expect(sheet.players.map(({ label, model }) => ({ label, model }))).toEqual([
      { label: 'A', model: 'ming-3.0-0.5b' },
      { label: 'B', model: 'voxcpm2' },
      { label: 'C', model: 'higgs-v3-q8_0' },
    ]);
    const htmlPlayers = [...sheet.html.matchAll(/<h2>Player ([A-C])<\/h2><audio controls preload="none" src="(audio-[A-C]\.wav)"/gu)]
      .map(([, label, audioPath]) => ({ label, audioPath }));
    expect(htmlPlayers).toEqual(sheet.key.players.map(({ label, audioPath }) => ({ label, audioPath })));
    expect(sheet.html).not.toMatch(/higgs-v3|ming-3|voxcpm/i);
  });
});
