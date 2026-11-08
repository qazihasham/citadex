import { describe, expect, it } from 'vitest';
import { buildVoicePresetArgs } from '../src/voices-presets';

describe('buildVoicePresetArgs', () => {
  it('builds a Qwen3-TTS CustomVoice command for the requested preset', () => {
    expect(buildVoicePresetArgs({
      modelDir: 'D:/models/audio/Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF',
      outputPath: 'C:/Citadex/spike-work/voices/candidates/preset-aiden.wav',
      voiceId: 'aiden',
      text: 'Welcome to Citadex.',
      seed: 1,
    })).toEqual([
      '--task', 'tts', '--family', 'qwen3_tts', '--model', 'D:/models/audio/Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF',
      '--backend', 'cuda', '--voice-id', 'aiden', '--text', 'Welcome to Citadex.', '--language', 'en',
      '--seed', '1', '--out', 'C:/Citadex/spike-work/voices/candidates/preset-aiden.wav',
    ]);
  });
});
