import { describe, expect, it } from 'vitest';
import {
  buildVoiceCatalogue,
  loadVoicePicks,
  previewLine,
  shouldBuildVoicePreview,
  type VoicePick,
} from '../src/voice-library-build';

const picks: VoicePick[] = [
  { id: 'maya', name: 'Maya', description: 'Warm and upbeat · American', source: 'hosts/A.wav' },
  { id: 'theo', name: 'Theo', description: 'Friendly · American', source: 'hosts/B.wav' },
];

describe('Voice library build', () => {
  it('loads the picked Voices in catalogue order from data', () => {
    expect(loadVoicePicks().map(({ id, name, description, source }) => [id, name, description, source])).toEqual([
      ['theo', 'Theo', 'Friendly and relaxed, a little playful · American', 'hosts/B.wav'],
      ['maya', 'Maya', 'Warm and upbeat, curious · American', 'hosts/A.wav'],
      ['ethan', 'Ethan', 'Warm and steady, a little deeper · American', 'library-candidates/Ethan-1.wav'],
      ['isla', 'Isla', 'Warm and articulate · British', 'library-candidates-r2/Isla-4.wav'],
      ['sam', 'Sam', 'Upbeat and expressive · American', 'library-candidates/Sam-2.wav'],
      ['nora', 'Nora', 'Calm and grounded, low and clear · American', 'library-candidates-r2/Nora-r2-3.wav'],
      ['oliver', 'Oliver', 'Friendly and witty, relaxed · British', 'library-candidates/Oliver-1.wav'],
      ['jess', 'Jess', 'Warm and lively, relaxed · American', 'library-candidates-r2/Jess-r2-2.wav'],
    ]);
  });

  it('writes the preview line using the Voice name', () => {
    expect(previewLine('Maya')).toBe("Hi, I'm Maya. Welcome to Citadex! Today we're digging into how sleep shapes memory, so let's get started.");
  });

  it('builds a catalogue in pick order with unique Voices and relative paths to every clip', () => {
    expect(buildVoiceCatalogue(picks, new Map([['maya', 5.2], ['theo', 4.8]]))).toEqual({
      voices: [
        { id: 'maya', name: 'Maya', description: 'Warm and upbeat · American', reference: 'maya/reference.wav', preview: 'maya/preview.wav', previewSeconds: 5.2 },
        { id: 'theo', name: 'Theo', description: 'Friendly · American', reference: 'theo/reference.wav', preview: 'theo/preview.wav', previewSeconds: 4.8 },
      ],
    });
    expect(() => buildVoiceCatalogue([picks[0], { ...picks[1], id: 'maya' }], new Map())).toThrow(/unique/);
    expect(() => buildVoiceCatalogue([picks[0], { ...picks[1], name: 'Maya' }], new Map())).toThrow(/unique/);
  });

  it('skips an existing preview unless force is enabled', () => {
    expect(shouldBuildVoicePreview(true)).toBe(false);
    expect(shouldBuildVoicePreview(true, true)).toBe(true);
    expect(shouldBuildVoicePreview(false)).toBe(true);
  });
});
