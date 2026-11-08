import { describe, expect, it } from 'vitest';
import { buildVoiceDesignArgs, loadHostVoices } from '../src/voices-design';

describe('buildVoiceDesignArgs', () => {
  it('builds a Qwen3-TTS VoiceDesign command with the selected host description and seed', () => {
    expect(buildVoiceDesignArgs({
      modelDir: 'D:/models/audio/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF',
      outputPath: 'C:/Citadex/spike-work/voices/candidates/design-A-2.wav',
      description: 'Female, late twenties, warm and upbeat, curious, conversational neutral American English, natural pace with energy.',
      text: 'Welcome to Citadex, where we explore research together. Today, we will examine the evidence, ask thoughtful questions, and connect useful ideas. Join us as we take our time, stay curious, and discover what the sources can teach us.',
      seed: 2,
    })).toEqual([
      '--task', 'vdes', '--family', 'qwen3_tts', '--model', 'D:/models/audio/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF',
      '--backend', 'cuda', '--instruct', 'Female, late twenties, warm and upbeat, curious, conversational neutral American English, natural pace with energy.',
      '--text', 'Welcome to Citadex, where we explore research together. Today, we will examine the evidence, ask thoughtful questions, and connect useful ideas. Join us as we take our time, stay curious, and discover what the sources can teach us.',
      '--language', 'en', '--seed', '2', '--out', 'C:/Citadex/spike-work/voices/candidates/design-A-2.wav',
    ]);
  });
});

describe('loadHostVoices', () => {
  it('loads the shared passage and the two specified original host personas', () => {
    const voices = loadHostVoices();

    expect(voices.passage.split(/\s+/)).toHaveLength(38);
    expect(voices.hosts).toEqual([
      {
        id: 'A',
        role: 'leads',
        description: 'Female, late twenties, warm and upbeat, curious, conversational neutral American English, natural pace with energy.',
      },
      {
        id: 'B',
        role: 'asks and reacts',
        description: 'Male, late twenties to early thirties, friendly and relaxed, a little playful, conversational neutral American English.',
      },
    ]);
  });

  it('rejects a hosts file that does not define both hosts', () => {
    expect(() => loadHostVoices('not-a-real-hosts-file.json')).toThrow(/hosts/);
  });
});
