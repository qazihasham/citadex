import { describe, expect, it } from 'vitest';
import { buildLlamaServerArgs, parseLlamaChatResponse } from '../src/llama';

describe('buildLlamaServerArgs', () => {
  it('builds the Gemma server command arguments', () => {
    expect(buildLlamaServerArgs({ modelPath: 'D:/models/gemma.gguf', projectorPath: 'D:/models/mmproj.gguf', port: 43123 }))
      .toEqual(['-m', 'D:/models/gemma.gguf', '--mmproj', 'D:/models/mmproj.gguf', '-ngl', '99', '-c', '4096', '--host', '127.0.0.1', '--port', '43123', '--no-webui', '--reasoning', 'off']);
  });
});

describe('parseLlamaChatResponse', () => {
  it('extracts response text and generation speed', () => {
    expect(parseLlamaChatResponse(JSON.stringify({
      choices: [{ message: { content: 'ready' } }],
      timings: { predicted_per_second: 12.5 },
    }))).toEqual({ responseText: 'ready', reasoningChars: 0, generationTokensPerSecond: 12.5 });
  });

  it('returns the reasoning content length', () => {
    expect(parseLlamaChatResponse(JSON.stringify({
      choices: [{ message: { content: 'ready', reasoning_content: 'thinking' } }],
    }))).toEqual({ responseText: 'ready', reasoningChars: 8, generationTokensPerSecond: null });
  });

  it('returns null speed when timings are missing', () => {
    expect(parseLlamaChatResponse(JSON.stringify({ choices: [{ message: { content: 'ready' } }] })))
      .toEqual({ responseText: 'ready', reasoningChars: 0, generationTokensPerSecond: null });
  });
});
