import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../src/config';
import {
  buildHiggsAudioArgs,
  buildVoiceCatalogue,
  loadVoicePicks,
  maxSpeechSeconds,
  previewLine,
  renderHiggsWithSeedRetries,
  shouldBuildVoicePreview,
  type VoicePick,
} from '../src/voice-library-build';

const picks: VoicePick[] = [
  { id: 'maya', name: 'Maya', description: 'Warm and upbeat', source: 'hosts/A.wav', referenceText: 'Maya reference.' },
  { id: 'theo', name: 'Theo', description: 'Friendly', source: 'hosts/B.wav', referenceText: 'Theo reference.' },
];

describe('Voice library build', () => {
  it('loads the nine picked Voices in catalogue order from data', () => {
    expect(loadVoicePicks(join(loadConfig().workDir, 'voices')).map(({ id, name, description, source }) => [id, name, description, source])).toEqual([
      ['david', 'David', 'Real and laid back', 'elevenlabs/david/reference15.wav'],
      ['siren', 'Siren', 'Natural, realistic and conversational', 'elevenlabs/siren/reference15.wav'],
      ['lauren', 'Lauren', 'Friendly, comforting and soft', 'elevenlabs/lauren/reference15.wav'],
      ['jarnathan', 'Jarnathan', 'Confident and versatile', 'elevenlabs/jarnathan/reference15.wav'],
      ['ryan', 'Ryan', 'Pleasant and smooth', 'elevenlabs/ryan/reference15.wav'],
      ['hope', 'Hope', 'Upbeat and clear', 'elevenlabs/hope/reference15.wav'],
      ['jessica', 'Jessica', 'Playful, bright and warm', 'elevenlabs/jessica/reference15.wav'],
      ['karina', 'Karina', 'Warm, natural and conversational', 'elevenlabs/karina/reference15.wav'],
      ['mike', 'Mike', 'Warm, sincere and dynamic', 'elevenlabs/mike/reference15.wav'],
    ]);
  });

  it('writes the preview line using the Voice name', () => {
    expect(previewLine('Maya')).toBe("Hi, I'm Maya. Welcome to Citadex! Today we're digging into how sleep shapes memory, so let's get started.");
  });

  it('sets the speech length limit from whitespace-separated words', () => {
    expect(maxSpeechSeconds('one two three')).toBe(3.5);
    expect(maxSpeechSeconds('  one\ttwo\nthree  ')).toBe(3.5);
    expect(maxSpeechSeconds('')).toBe(2);
  });

  it('builds the Higgs request with its reference transcript and selected seed', () => {
    expect(buildHiggsAudioArgs({ modelDir: 'models/Higgs', referencePath: 'voice/reference.wav', referenceText: 'exact words', outputPath: 'voice/preview.wav', text: 'preview line', seed: 11 })).toEqual([
      '--task', 'tts', '--family', 'higgs_audio_tts', '--model', 'models/Higgs', '--backend', 'cuda',
      '--voice-ref', 'voice/reference.wav', '--reference-text', 'exact words', '--request-option', 'seed=11',
      '--text', 'preview line', '--out', 'voice/preview.wav',
    ]);
  });

  it('retries failed Higgs previews with seeds 23 then 7', async () => {
    const seeds: number[] = [];
    const result = await renderHiggsWithSeedRetries(async (seed) => {
      seeds.push(seed);
      if (seed !== 7) throw new Error(`failed ${seed}`);
      return 'rendered';
    });
    expect(seeds).toEqual([11, 23, 7]);
    expect(result).toBe('rendered');
  });

  it('retries an over-long preview with the next seed', async () => {
    const seeds: number[] = [];
    const limit = maxSpeechSeconds('one two');
    const result = await renderHiggsWithSeedRetries(async (seed) => {
      seeds.push(seed);
      const duration = seed === 11 ? limit + 1 : limit;
      if (duration > limit) throw new Error(`over limit: ${duration} > ${limit}`);
      return duration;
    });
    expect(seeds).toEqual([11, 23]);
    expect(result).toBe(limit);
  });

  it('loads the exact reference transcript and rejects a missing transcript file', () => {
    const root = mkdtempSync(join(tmpdir(), 'citadex-voices-'));
    try {
      const clipDir = join(root, 'voices', 'elevenlabs', 'david');
      mkdirSync(clipDir, { recursive: true });
      writeFileSync(join(root, 'picks.json'), JSON.stringify([{ id: 'david', name: 'David', description: 'Real and laid back', source: 'elevenlabs/david/reference15.wav' }]));
      writeFileSync(join(clipDir, 'reference15.txt'), '  exact reference transcript\n');
      expect(loadVoicePicks(join(root, 'voices'), join(root, 'picks.json'))[0].referenceText).toBe('  exact reference transcript\n');
      rmSync(join(clipDir, 'reference15.txt'));
      expect(() => loadVoicePicks(join(root, 'voices'), join(root, 'picks.json'))).toThrow(/transcript/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('builds a catalogue in pick order with reference text and unique Voices', () => {
    expect(buildVoiceCatalogue(picks, new Map([['maya', 5.2], ['theo', 4.8]]))).toEqual({
      voices: [
        { id: 'maya', name: 'Maya', description: 'Warm and upbeat', reference: 'maya/reference.wav', preview: 'maya/preview.wav', previewSeconds: 5.2, referenceText: 'Maya reference.' },
        { id: 'theo', name: 'Theo', description: 'Friendly', reference: 'theo/reference.wav', preview: 'theo/preview.wav', previewSeconds: 4.8, referenceText: 'Theo reference.' },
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

  it('parses model and force options and rejects unknown arguments', async () => {
    const { parseVoiceLibraryBuildArgs } = await import('../src/voice-library-build');
    expect(parseVoiceLibraryBuildArgs(['--model', 'Higgs-Q8', '--force'])).toEqual({ modelFolder: 'Higgs-Q8', force: true });
    expect(parseVoiceLibraryBuildArgs([])).toEqual({ modelFolder: 'Higgs-Audio-v3-TTS-4B-GGUF', force: false });
    expect(() => parseVoiceLibraryBuildArgs(['--wat'])).toThrow(/unknown argument/);
    expect(() => parseVoiceLibraryBuildArgs(['--model'])).toThrow(/requires/);
  });
});
