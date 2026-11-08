import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildVibeVoiceArgs } from '../src/bakeoff-vibevoice';

describe('buildVibeVoiceArgs', () => {
  it('builds a CUDA cloning command with host samples ordered A then B and preserves dialogue lines', () => {
    const text = 'Speaker 1: Hello.\nSpeaker 2: Hi there.';
    const args = buildVibeVoiceArgs({
      modelDir: 'D:/models/audio/VibeVoice-1.5B-GGUF',
      outputPath: 'C:/Citadex/spike-work/voices/bakeoff/vibevoice-2min.wav',
      hostsDir: 'C:/Citadex/spike-work/voices/hosts',
      text,
    });

    expect(args).toEqual([
      '--task', 'tts', '--family', 'vibevoice', '--model', 'D:/models/audio/VibeVoice-1.5B-GGUF',
      '--backend', 'cuda', '--request-option', `voice_samples=${join('C:/Citadex/spike-work/voices/hosts', 'A.wav')},${join('C:/Citadex/spike-work/voices/hosts', 'B.wav')}`,
      '--request-option', 'seed=7', '--text', text, '--out', 'C:/Citadex/spike-work/voices/bakeoff/vibevoice-2min.wav',
    ]);
    expect(args[args.indexOf('--text') + 1]).toBe('Speaker 1: Hello.\nSpeaker 2: Hi there.');
  });

  it('rejects dialogue that exceeds the Windows command-line limit', () => {
    expect(() => buildVibeVoiceArgs({
      modelDir: 'D:/models/audio/VibeVoice-1.5B-GGUF',
      outputPath: 'C:/out.wav',
      hostsDir: 'C:/hosts',
      text: 'x'.repeat(32_768),
    })).toThrow(/32767.*characters/);
  });

  it('accepts one reference clip for a single Voice preview', () => {
    const args = buildVibeVoiceArgs({
      modelDir: 'D:/models/audio/VibeVoice-1.5B-GGUF',
      outputPath: 'C:/out.wav',
      voiceSamples: ['C:/voices/theo/reference.wav'],
      text: 'Speaker 1: Hello.',
    });
    expect(args).toContain('voice_samples=C:/voices/theo/reference.wav');
    expect(args).toContain('seed=7');
  });

  it('adds caller supplied request options after the fixed seed', () => {
    const args = buildVibeVoiceArgs({
      modelDir: 'D:/models/audio/VibeVoice-1.5B-GGUF',
      outputPath: 'C:/out.wav',
      voiceSamples: ['C:/voices/theo/reference.wav'],
      text: 'Speaker 1: Hello.',
      requestOptions: ['num_inference_steps=40', 'guidance_scale=2.0'],
    });
    expect(args.slice(args.indexOf('--request-option'))).toEqual([
      '--request-option', 'voice_samples=C:/voices/theo/reference.wav',
      '--request-option', 'seed=7',
      '--request-option', 'num_inference_steps=40',
      '--request-option', 'guidance_scale=2.0',
      '--text', 'Speaker 1: Hello.', '--out', 'C:/out.wav',
    ]);
  });
});
