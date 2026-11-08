import { describe, expect, it } from 'vitest';
import { loadVoiceLibrary } from '../src/voices-library';
import { buildVoiceLibrarySheet } from '../src/voices-library-sheet';

describe('loadVoiceLibrary', () => {
  it('loads the fixed Voices and six named candidate slots', () => {
    const library = loadVoiceLibrary();

    expect(library.fixedVoices).toEqual([
      { name: 'Maya', description: 'Female, late twenties, warm and upbeat, curious', clip: 'A.wav' },
      { name: 'Theo', description: 'Male, late twenties to early thirties, friendly and relaxed, a little playful', clip: 'B.wav' },
    ]);
    expect(library.slots.map(({ name, description }) => [name, description])).toEqual([
      ['Jess', 'Female, late twenties, bright and energetic, quick-witted, conversational neutral American English.'],
      ['Nora', 'Female, early thirties, calm and warm, slightly lower pitch, thoughtful, conversational neutral American English.'],
      ['Sam', 'Male, late twenties, upbeat and expressive, enthusiastic, conversational neutral American English.'],
      ['Ethan', 'Male, early thirties, warm and steady, slightly deeper voice, thoughtful, conversational neutral American English.'],
      ['Isla', 'Female, late twenties to early thirties, warm and articulate, friendly, conversational Southern British English.'],
      ['Oliver', 'Male, late twenties to early thirties, friendly and witty, relaxed, conversational Southern British English.'],
    ]);
  });
});

describe('buildVoiceLibrarySheet', () => {
  it('lists the fixed Voices first and leaves pick and rename cells blank', () => {
    const markdown = buildVoiceLibrarySheet({
      fixedVoices: [{ name: 'Maya', description: 'Warm', filePath: 'C:/work/voices/hosts/A.wav' }],
      candidates: [{
        name: 'Jess', description: 'Bright', seed: 2, durationSeconds: 3.25,
        filePath: 'C:/work/voices/library-candidates/Jess-2.wav',
      }],
    });

    expect(markdown).toContain('| Name | Description | Seed | Duration (seconds) | Full file path | Status | Pick (one per name) | Rename to (optional) |');
    expect(markdown.indexOf('| Maya | Warm |  |  | C:/work/voices/hosts/A.wav | already picked |')).toBeLessThan(markdown.indexOf('| Jess | Bright | 2 | 3.25 |'));
    expect(markdown).toContain('| Maya | Warm |  |  | C:/work/voices/hosts/A.wav | already picked |  |  |');
    expect(markdown).toContain('| Jess | Bright | 2 | 3.25 | C:/work/voices/library-candidates/Jess-2.wav |  |  |  |');
  });
});
