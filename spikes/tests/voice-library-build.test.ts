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
    expect(loadVoicePicks().map(({ id, name, source }) => [id, name, source])).toEqual([
      ['theo', 'Theo', 'hosts/B.wav'],
      ['maya', 'Maya', 'hosts/A.wav'],
      ['ethan', 'Ethan', 'library-candidates/Ethan-1.wav'],
      ['isla', 'Isla', 'library-candidates/Isla-1.wav'],
      ['sam', 'Sam', 'library-candidates/Sam-2.wav'],
      ['nora', 'Nora', 'library-candidates/Nora-3.wav'],
      ['oliver', 'Oliver', 'library-candidates/Oliver-1.wav'],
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
