export interface LlamaServerArgsOptions {
  modelPath: string;
  projectorPath: string;
  port: number;
}

export function buildLlamaServerArgs(options: LlamaServerArgsOptions): string[] {
  return [
    '-m', options.modelPath,
    '--mmproj', options.projectorPath,
    '-ngl', '99',
    '-c', '4096',
    '--host', '127.0.0.1',
    '--port', String(options.port),
    '--no-webui',
    '--reasoning', 'off',
  ];
}

export interface LlamaChatResponse {
  responseText: string;
  reasoningChars: number;
  generationTokensPerSecond: number | null;
}

export function parseLlamaChatResponse(body: string): LlamaChatResponse {
  const parsed: unknown = JSON.parse(body);
  if (typeof parsed !== 'object' || parsed === null || !Array.isArray((parsed as { choices?: unknown }).choices)) {
    throw new Error('llama chat response has no choices array');
  }
  const message = (parsed as { choices: Array<{ message?: { content?: unknown; reasoning_content?: unknown } }> }).choices[0]?.message;
  if (typeof message?.content !== 'string') {
    throw new Error('llama chat response has no text content');
  }
  const timings = (parsed as { timings?: { predicted_per_second?: unknown } }).timings;
  const speed = timings?.predicted_per_second;
  return {
    responseText: message.content,
    reasoningChars: typeof message.reasoning_content === 'string' ? message.reasoning_content.length : 0,
    generationTokensPerSecond: typeof speed === 'number' && Number.isFinite(speed) ? speed : null,
  };
}
