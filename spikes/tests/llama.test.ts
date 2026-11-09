import { describe, expect, it } from 'vitest';
import { buildLlamaServerArgs, classifyLlamaHealthStatus, parseLlamaChatResponse, parseLlamaTimings } from '../src/llama';

describe('classifyLlamaHealthStatus', () => {
  it('marks HTTP 200 as ready', () => {
    expect(classifyLlamaHealthStatus(200)).toBe('ready');
  });

  it('keeps waiting for HTTP 503 while the model loads', () => {
    expect(classifyLlamaHealthStatus(503)).toBe('retry');
  });

  it('fails for other HTTP statuses', () => {
    expect(classifyLlamaHealthStatus(500)).toBe('fail');
  });
});

describe('buildLlamaServerArgs', () => {
  it('builds the Gemma server command arguments', () => {
    expect(buildLlamaServerArgs({ modelPath: 'D:/models/gemma.gguf', projectorPath: 'D:/models/mmproj.gguf', port: 43123 }))
      .toEqual(['-m', 'D:/models/gemma.gguf', '--mmproj', 'D:/models/mmproj.gguf', '-ngl', '99', '-c', '4096', '--host', '127.0.0.1', '--port', '43123', '--no-webui', '--reasoning', 'off']);
  });

  it('accepts context size and additional server flags for benchmarks', () => {
    expect(buildLlamaServerArgs({
      modelPath: 'model.gguf', projectorPath: 'mmproj.gguf', port: 43123,
      contextSize: 8192, extraArgs: ['-np', '1', '--no-cache-prompt'],
    })).toEqual([
      '-m', 'model.gguf', '--mmproj', 'mmproj.gguf', '-ngl', '99', '-c', '8192',
      '--host', '127.0.0.1', '--port', '43123', '--no-webui', '--reasoning', 'off',
      '-np', '1', '--no-cache-prompt',
    ]);
  });

  it('allows embedding servers to stay on CPU', () => {
    expect(buildLlamaServerArgs({
      modelPath: 'model.gguf', port: 43123, contextSize: 4096, batchSize: 4096, gpuLayers: 0,
      extraArgs: ['--embedding', '--pooling', 'mean'],
    })).toEqual([
      '-m', 'model.gguf', '-ngl', '0', '-c', '4096',
      '-b', '4096', '-ub', '4096',
      '--host', '127.0.0.1', '--port', '43123', '--no-webui', '--reasoning', 'off',
      '--embedding', '--pooling', 'mean',
    ]);
  });
});

describe('parseLlamaChatResponse', () => {
  it('extracts response text and generation speed', () => {
    expect(parseLlamaChatResponse(JSON.stringify({
      choices: [{ message: { content: 'ready' } }],
      timings: { predicted_per_second: 12.5 },
    }))).toEqual({ responseText: 'ready', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: 12.5 });
  });

  it('extracts prompt and predicted token speeds from timings', () => {
    expect(parseLlamaChatResponse(JSON.stringify({
      choices: [{ message: { content: 'ready' } }],
      timings: { prompt_n: 2048, prompt_per_second: 123.4, predicted_n: 256, predicted_per_second: 21.5 },
    }))).toMatchObject({
      promptTokens: 2048,
      promptTokensPerSecond: 123.4,
      predictedTokens: 256,
      generationTokensPerSecond: 21.5,
    });
  });

  it('returns the reasoning content length', () => {
    expect(parseLlamaChatResponse(JSON.stringify({
      choices: [{ message: { content: 'ready', reasoning_content: 'thinking' } }],
    }))).toEqual({ responseText: 'ready', reasoningChars: 8, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null });
  });

  it('returns null speed when timings are missing', () => {
    expect(parseLlamaChatResponse(JSON.stringify({ choices: [{ message: { content: 'ready' } }] })))
      .toEqual({ responseText: 'ready', reasoningChars: 0, promptTokens: null, promptTokensPerSecond: null, predictedTokens: null, generationTokensPerSecond: null });
  });
});

describe('parseLlamaTimings', () => {
  it('parses prompt and predicted counts and speeds', () => {
    expect(parseLlamaTimings({ prompt_n: 6144, prompt_per_second: 95.2, predicted_n: 256, predicted_per_second: 22.7 }))
      .toEqual({ promptTokens: 6144, promptTokensPerSecond: 95.2, predictedTokens: 256, generationTokensPerSecond: 22.7 });
  });
});
