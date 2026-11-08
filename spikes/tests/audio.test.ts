import { describe, expect, it } from 'vitest';
import { buildAudioCppArgs, parseModelRoot, readWavDurationSeconds } from '../src/audio';

describe('parseModelRoot', () => {
  it('reads model_root from audio.cpp output', () => {
    expect(parseModelRoot([
      'family=chatterbox_turbo',
      'variant=2fd1d3ab78a98d99',
      'model_root=C:\\Users\\x\\AppData\\Local\\Temp\\audiocpp-gguf\\2fd1d3ab78a98d99',
    ].join('\n'))).toBe('C:\\Users\\x\\AppData\\Local\\Temp\\audiocpp-gguf\\2fd1d3ab78a98d99');
  });
});

describe('buildAudioCppArgs', () => {
  it('builds a fixed-seed Chatterbox Turbo TTS command', () => {
    expect(buildAudioCppArgs({
      modelDir: 'D:/models/audio/Chatterbox-Turbo-GGUF',
      outputPath: 'C:/Citadex/spike-work/smoke/chatterbox.wav',
      text: 'Citadex is running audio locally on this machine.',
      seed: 42,
    })).toEqual([
      '--task', 'tts', '--family', 'chatterbox_turbo', '--model', 'D:/models/audio/Chatterbox-Turbo-GGUF',
      '--backend', 'cuda', '--text', 'Citadex is running audio locally on this machine.',
      '--out', 'C:/Citadex/spike-work/smoke/chatterbox.wav', '--seed', '42',
    ]);
  });
});

describe('readWavDurationSeconds', () => {
  it('reads duration from a PCM WAV data chunk and byte rate', () => {
    const wav = Buffer.alloc(44 + 32_000);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + 32_000, 4);
    wav.write('WAVE', 8);
    wav.write('fmt ', 12);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16_000, 24);
    wav.writeUInt32LE(32_000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(32_000, 40);

    expect(readWavDurationSeconds(wav)).toBe(1);
  });
});
