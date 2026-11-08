import { describe, expect, it } from 'vitest';
import { buildVoicesSheet } from '../src/voices-sheet';

describe('buildVoicesSheet', () => {
  it('lists each candidate with its model, seed or preset, duration, full path and empty host picks', () => {
    expect(buildVoicesSheet([
      {
        name: 'preset-aiden.wav',
        model: 'Qwen3-TTS CustomVoice',
        seedOrPreset: 'preset: aiden',
        durationSeconds: 12.34,
        filePath: 'C:/Citadex/spike-work/voices/candidates/preset-aiden.wav',
      },
      {
        name: 'design-A-2.wav',
        model: 'Qwen3-TTS VoiceDesign',
        seedOrPreset: 'seed: 2',
        durationSeconds: 15,
        filePath: 'C:/Citadex/spike-work/voices/candidates/design-A-2.wav',
      },
    ])).toBe([
      'Listen to every clip and mark one choice for Host A and one for Host B.',
      '',
      '| Name | Model | Seed or preset | Duration (seconds) | Full file path | Host A | Host B |',
      '| --- | --- | --- | ---: | --- | --- | --- |',
      '| preset-aiden.wav | Qwen3-TTS CustomVoice | preset: aiden | 12.34 | C:/Citadex/spike-work/voices/candidates/preset-aiden.wav |  |  |',
      '| design-A-2.wav | Qwen3-TTS VoiceDesign | seed: 2 | 15 | C:/Citadex/spike-work/voices/candidates/design-A-2.wav |  |  |',
      '',
    ].join('\n'));
  });
});
