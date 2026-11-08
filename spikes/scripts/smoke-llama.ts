import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join } from 'node:path';
import { loadConfig } from '../src/config';
import { readLock } from '../src/lockfile';
import { buildLlamaServerArgs, parseLlamaChatResponse } from '../src/llama';
import { EngineProcess } from '../src/server';
import { queryMemoryUsedMiB, VramSampler } from '../src/vram';
import { writeResult } from '../src/results';

async function findFreePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('could not reserve a local port');
  const { port } = address;
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function main(): Promise<void> {
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['llama.cpp'];
  if (engine === undefined) throw new Error('llama.cpp is missing from runtimes.lock.json; run npm run engines:install');

  const executable = join(config.runtimesDir, engine.exe);
  const modelPath = join(config.modelsDir, 'llm', 'gemma-4-12b', 'gemma-4-12b-it-qat-q4_0.gguf');
  const projectorPath = join(config.modelsDir, 'llm', 'gemma-4-12b', 'mmproj-gemma-4-12b-it-qat-q4_0.gguf');
  for (const path of [executable, modelPath, projectorPath]) {
    if (!existsSync(path)) throw new Error(`required file not found: ${path}`);
  }

  const port = await findFreePort();
  const args = buildLlamaServerArgs({ modelPath, projectorPath, port });
  const commandLine = [executable, ...args].map((part) => JSON.stringify(part)).join(' ');
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)),
    dirname(executable),
    env[pathKey],
  ].filter(Boolean).join(';');

  const sampler = new VramSampler();
  const samplerStarted = await sampler.start();
  if (!samplerStarted.ok) throw new Error(samplerStarted.error);

  const server = new EngineProcess();
  let readyMs: number | null = null;
  let responseText: string | null = null;
  let reasoningChars: number | null = null;
  let generationTokensPerSecond: number | null = null;
  let stopped = false;
  try {
    const started = server.start(executable, args, { cwd: dirname(executable), env });
    if (!started.ok) throw new Error(started.error);

    const readyStartedAt = performance.now();
    let health: Response | undefined;
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      try {
        health = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) });
        if (health.status === 200) break;
        health = undefined;
      } catch {
        // Retry while the server starts.
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (health === undefined) throw new Error(`llama-server did not return HTTP 200 from /health within 180000 ms`);
    readyMs = performance.now() - readyStartedAt;

    const chat = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'Reply with the single word: ready' }],
        max_tokens: 16,
        stream: false,
      }),
      signal: AbortSignal.timeout(180_000),
    });
    if (!chat.ok) throw new Error(`chat request failed with HTTP ${chat.status}: ${(await chat.text()).slice(0, 1000)}`);
    const parsed = parseLlamaChatResponse(await chat.text());
    responseText = parsed.responseText;
    reasoningChars = parsed.reasoningChars;
    generationTokensPerSecond = parsed.generationTokensPerSecond;
  } finally {
    if (server.pid !== null) {
      const result = await server.stop();
      if (!result.ok) throw new Error(`could not stop llama-server: ${result.error}`);
      stopped = true;
    }
  }

  const sampled = await sampler.stop();
  if (!sampled.ok) throw new Error(sampled.error);
  const vramAfterStopMiB = await queryMemoryUsedMiB();
  const withinBaselineTolerance = Math.abs(vramAfterStopMiB - sampled.sample.baselineMiB) <= 300;
  const pass = (responseText?.trim().length ?? 0) > 0 && withinBaselineTolerance;
  const measurements = {
    commandLine,
    timeToReadyMs: readyMs,
    responseText,
    reasoningChars,
    generationTokensPerSecond,
    baselineVramMiB: sampled.sample.baselineMiB,
    peakVramDeltaMiB: sampled.sample.deltaMiB,
    peakVramMiB: sampled.sample.peakMiB,
    vramAfterStopMiB,
    vramWithin300MiBOfBaseline: withinBaselineTolerance,
    pass,
  };
  const result = await writeResult('smoke-llama', measurements);
  console.log(JSON.stringify({ ...measurements, serverStopped: stopped, result: result.jsonPath }, null, 2));
  if (!pass) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`smoke:llama failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
