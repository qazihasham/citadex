import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { loadConfig } from '../src/config';
import { generateDeterministicPrompt, median } from '../src/llm-bench';
import { readLock } from '../src/lockfile';
import { buildLlamaServerArgs, parseLlamaChatResponse, waitForLlamaReady } from '../src/llama';
import { EngineProcess } from '../src/server';
import { VramSampler } from '../src/vram';
import { writeResult } from '../src/results';

const CONTEXTS = [8192, 16384];
const RUNS_PER_CONTEXT = 3;
const SEED = 481516;
const MAX_VRAM_MIB = 10.5 * 1024;
const MIN_GENERATION_TOKENS_PER_SECOND = 20;

function parseArgs(args: string[]): { name: string; model: string; mmproj: string } {
  const values: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (!key?.startsWith('--') || value === undefined || value.startsWith('--')) {
      throw new Error('usage: npm run bench:llm -- --name <label> --model <gguf> --mmproj <gguf>');
    }
    values[key.slice(2)] = value;
  }
  if (!values.name || !values.model || !values.mmproj) {
    throw new Error('usage: npm run bench:llm -- --name <label> --model <gguf> --mmproj <gguf>');
  }
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(values.name)) throw new Error('--name must contain only letters, numbers, dots, underscores or hyphens');
  return { name: values.name, model: resolve(values.model), mmproj: resolve(values.mmproj) };
}

async function findFreePort(): Promise<number> {
  const { createServer } = await import('node:net');
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('could not reserve a local port');
  const port = address.port;
  await new Promise<void>((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return port;
}

async function tokenize(baseUrl: string, content: string): Promise<number> {
  const response = await fetch(`${baseUrl}/tokenize`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`tokenize request failed with HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const body: unknown = await response.json();
  if (typeof body !== 'object' || body === null || !Array.isArray((body as { tokens?: unknown }).tokens)) {
    throw new Error('tokenize response has no tokens array');
  }
  return (body as { tokens: unknown[] }).tokens.length;
}

async function makePrompt(baseUrl: string, contextSize: number): Promise<{ prompt: string; tokenCount: number }> {
  const target = Math.floor(contextSize * 0.75);
  let wordCount = Math.max(1, Math.floor(target / 1.5));
  let prompt = '';
  let tokenCount = 0;
  while (tokenCount < target * 0.95) {
    wordCount += prompt.length === 0 ? 0 : Math.max(32, Math.floor(contextSize / 8));
    prompt = generateDeterministicPrompt(SEED, wordCount);
    tokenCount = await tokenize(baseUrl, prompt);
    if (tokenCount > contextSize * 0.90) throw new Error(`generated prompt is too large (${tokenCount} tokens for context ${contextSize})`);
  }
  return { prompt, tokenCount };
}

async function runOnce(options: {
  executable: string; model: string; mmproj: string; contextSize: number;
  runtimesDir: string; dllDirs: string[];
}): Promise<Record<string, unknown>> {
  const port = await findFreePort();
  const args = buildLlamaServerArgs({
    modelPath: options.model,
    projectorPath: options.mmproj,
    port,
    contextSize: options.contextSize,
    extraArgs: ['-np', '1', '--no-cache-prompt'],
  });
  const commandLine = [options.executable, ...args].map((part) => JSON.stringify(part)).join(' ');
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...options.dllDirs.map((dir) => join(options.runtimesDir, dir)),
    dirname(options.executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const sampler = new VramSampler();
  const samplerStarted = await sampler.start();
  if (!samplerStarted.ok) throw new Error(samplerStarted.error);
  const server = new EngineProcess();
  let serverStopped = false;
  try {
    const started = server.start(options.executable, args, { cwd: dirname(options.executable), env });
    if (!started.ok) throw new Error(started.error);
    const readyStartedAt = performance.now();
    await waitForLlamaReady(`http://127.0.0.1:${port}/health`, 300_000);
    const timeToReadyMs = performance.now() - readyStartedAt;

    const baseUrl = `http://127.0.0.1:${port}`;
    const { prompt, tokenCount } = await makePrompt(baseUrl, options.contextSize);
    const chat = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 256,
        ignore_eos: true,
        temperature: 0,
        seed: SEED,
        stream: false,
      }),
      signal: AbortSignal.timeout(300_000),
    });
    if (!chat.ok) throw new Error(`chat request failed with HTTP ${chat.status}: ${(await chat.text()).slice(0, 1000)}`);
    const parsed = parseLlamaChatResponse(await chat.text());
    const stopped = await server.stop();
    if (!stopped.ok) throw new Error(`could not stop llama-server: ${stopped.error}`);
    serverStopped = true;
    const sampled = await sampler.stop();
    if (!sampled.ok) throw new Error(sampled.error);
    const peakVramMiB = sampled.sample.peakMiB;
    const flags: string[] = [];
    if (peakVramMiB > MAX_VRAM_MIB) flags.push('peak_vram_over_10_5_gb');
    if (parsed.generationTokensPerSecond === null || parsed.generationTokensPerSecond < MIN_GENERATION_TOKENS_PER_SECOND) {
      flags.push('generation_under_20_tok_s');
    }
    if ((parsed.predictedTokens ?? 0) < 256) flags.push('generated_under_256_tokens');
    return {
      commandLine,
      timeToReadyMs,
      requestedPromptTokens: tokenCount,
      promptTokens: parsed.promptTokens,
      promptTokensPerSecond: parsed.promptTokensPerSecond,
      predictedTokens: parsed.predictedTokens,
      generationTokensPerSecond: parsed.generationTokensPerSecond,
      baselineVramMiB: sampled.sample.baselineMiB,
      peakVramDeltaMiB: sampled.sample.deltaMiB,
      peakVramMiB,
      flashAttention: 'auto (llama-server default; resolved value not logged)',
      flags,
      serverStopped,
    };
  } finally {
    if (server.pid !== null && !serverStopped) {
      const stopped = await server.stop();
      if (!stopped.ok) throw new Error(`could not stop llama-server: ${stopped.error}`);
    }
    if (!serverStopped) await sampler.stop();
  }
}

async function main(): Promise<void> {
  const cli = parseArgs(process.argv.slice(2));
  for (const path of [cli.model, cli.mmproj]) if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['llama.cpp'];
  if (engine === undefined) throw new Error('llama.cpp is missing from runtimes.lock.json; run npm run engines:install');
  const executable = join(config.runtimesDir, engine.exe);
  if (!existsSync(executable)) throw new Error(`required file not found: ${executable}`);

  const contexts: Record<string, unknown>[] = [];
  for (const contextSize of CONTEXTS) {
    const runs: Record<string, unknown>[] = [];
    for (let runNumber = 1; runNumber <= RUNS_PER_CONTEXT; runNumber += 1) {
      console.log(`Running ${contextSize} context, run ${runNumber}/${RUNS_PER_CONTEXT}...`);
      runs.push(await runOnce({ executable, model: cli.model, mmproj: cli.mmproj, contextSize, runtimesDir: config.runtimesDir, dllDirs: engine.dllDirs }));
    }
    const speeds = (key: string): number[] => runs.map((run) => run[key]).filter((value): value is number => typeof value === 'number');
    contexts.push({
      contextSize,
      medians: {
        timeToReadyMs: median(speeds('timeToReadyMs')),
        promptTokensPerSecond: median(speeds('promptTokensPerSecond')),
        generationTokensPerSecond: median(speeds('generationTokensPerSecond')),
        peakVramDeltaMiB: median(speeds('peakVramDeltaMiB')),
      },
      runs,
    });
  }
  const measurements = { model: cli.model, mmproj: cli.mmproj, seed: SEED, contexts };
  const written = await writeResult(`llm-bench-${cli.name}`, measurements);
  const flaggedRuns = contexts.flatMap((context) => (context.runs as Record<string, unknown>[]).filter((run) => (run.flags as string[]).length > 0));
  console.log(JSON.stringify({ result: written.jsonPath, contexts: contexts.length, runs: contexts.length * RUNS_PER_CONTEXT, flaggedRuns: flaggedRuns.length }, null, 2));
  if (flaggedRuns.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`bench:llm failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
