import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { buildMossArgs } from '../src/bakeoff-moss';

describe('buildMossArgs', () => {
  it('builds the MOSS-TTSD cloning command with both hosts and English dialogue', () => {
    expect(buildMossArgs({
      modelDir: 'D:/models/audio/MOSS-TTSD-GGUF',
      outputPath: 'C:/Citadex/spike-work/voices/bakeoff/moss-2min.wav',
      hostsDir: 'C:/Citadex/spike-work/voices/hosts',
      referenceText: '[S1] Host A passage. [S2] Host B passage.',
      text: '[S1] Hello. [S2] Hi there.',
    })).toEqual([
      '--task', 'clon', '--family', 'moss_ttsd', '--model', 'D:/models/audio/MOSS-TTSD-GGUF',
      '--backend', 'cuda', '--request-option', `voice_samples=${join('C:/Citadex/spike-work/voices/hosts', 'A.wav')},${join('C:/Citadex/spike-work/voices/hosts', 'B.wav')}`,
      '--request-option', 'reference_text=[S1] Host A passage. [S2] Host B passage.',
      '--request-option', 'language=English', '--seed', '7', '--text', '[S1] Hello. [S2] Hi there.',
      '--out', 'C:/Citadex/spike-work/voices/bakeoff/moss-2min.wav',
    ]);
  });

  it('rejects dialogue that exceeds the Windows command-line limit', () => {
    expect(() => buildMossArgs({
      modelDir: 'D:/models/audio/MOSS-TTSD-GGUF',
      outputPath: 'C:/out.wav',
      hostsDir: 'C:/hosts',
      referenceText: '[S1] Host A. [S2] Host B.',
      text: 'x'.repeat(32_768),
    })).toThrow(/32767.*characters/);
  });
});
