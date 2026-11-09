export interface LlamaServerArgsOptions {
  modelPath: string;
  projectorPath?: string;
  port: number;
  contextSize?: number;
  batchSize?: number;
  gpuLayers?: number;
  extraArgs?: string[];
}

export type LlamaHealthStatus = 'ready' | 'retry' | 'fail';

export function classifyLlamaHealthStatus(status: number): LlamaHealthStatus {
  if (status === 200) return 'ready';
  if (status === 503) return 'retry';
  return 'fail';
}

export async function waitForLlamaReady(url: string, timeoutMs = 300_000): Promise<void> {
  const intervalMs = 250;
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error(`llama-server did not become ready within ${timeoutMs} ms`);

    let response: Response | undefined;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(Math.min(1000, remaining)) });
    } catch {
      // Connection errors are expected until llama-server starts listening.
    }

    if (response !== undefined) {
      const status = classifyLlamaHealthStatus(response.status);
      if (status === 'ready') return;
      if (status === 'fail') throw new Error(`llama-server health returned HTTP ${response.status}`);
      await response.body?.cancel();
    }

    await new Promise((resolve) => setTimeout(resolve, Math.min(intervalMs, Math.max(1, deadline - Date.now()))));
  }
}

export function buildLlamaServerArgs(options: LlamaServerArgsOptions): string[] {
  return [
    '-m', options.modelPath,
    ...(options.projectorPath ? ['--mmproj', options.projectorPath] : []),
    '-ngl', String(options.gpuLayers ?? 99),
    '-c', String(options.contextSize ?? 4096),
    ...(options.batchSize === undefined ? [] : ['-b', String(options.batchSize), '-ub', String(options.batchSize)]),
    '--host', '127.0.0.1',
    '--port', String(options.port),
    '--no-webui',
    '--reasoning', 'off',
    ...(options.extraArgs ?? []),
  ];
}

export interface LlamaChatResponse {
  responseText: string;
  reasoningChars: number;
  generationTokensPerSecond: number | null;
  promptTokens: number | null;
  promptTokensPerSecond: number | null;
  predictedTokens: number | null;
}

export interface LlamaTimings {
  promptTokens: number | null;
  promptTokensPerSecond: number | null;
  predictedTokens: number | null;
  generationTokensPerSecond: number | null;
}

export function parseLlamaTimings(value: unknown): LlamaTimings {
  const timings = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  const finiteNumber = (entry: unknown): number | null => typeof entry === 'number' && Number.isFinite(entry) ? entry : null;
  return {
    promptTokens: finiteNumber(timings.prompt_n),
    promptTokensPerSecond: finiteNumber(timings.prompt_per_second),
    predictedTokens: finiteNumber(timings.predicted_n),
    generationTokensPerSecond: finiteNumber(timings.predicted_per_second),
  };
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
  const timings = parseLlamaTimings((parsed as { timings?: unknown }).timings);
  return {
    responseText: message.content,
    reasoningChars: typeof message.reasoning_content === 'string' ? message.reasoning_content.length : 0,
    ...timings,
  };
}
