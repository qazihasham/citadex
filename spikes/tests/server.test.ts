import { appendFileSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
import { EngineProcess } from '../src/server';

const tempRoots: string[] = [];
const processes: EngineProcess[] = [];

afterEach(() => {
  for (const p of processes.splice(0)) void p.stop();
  for (const dir of tempRoots.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function start(script: string, env: NodeJS.ProcessEnv = {}): EngineProcess {
  const engine = new EngineProcess();
  const result = engine.start(process.execPath, ['-e', script], { env: { ...process.env, ...env } });
  if (!result.ok) throw new Error(result.error);
  processes.push(engine);
  return engine;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Parent spawns a child that appends a heartbeat line to $HB every 100 ms.
// If stop() kills only the top process, the heartbeat keeps growing.
const TREE_SCRIPT = `
const { spawn } = require('child_process');
const child = spawn(process.execPath, ['-e', [
  'const fs = require("fs");',
  'const beat = () => fs.appendFileSync(process.env.HB, "beat\\\\n");',
  'beat();',
  'setInterval(beat, 100);',
].join('')], { stdio: ['ignore', 'inherit', 'inherit'] });
console.log('parent-ready pid=' + process.pid + ' child=' + child.pid);
setInterval(() => {}, 60000);
`;

describe('EngineProcess', () => {
  it('starts, exposes output and resolves waitForLine with elapsed time', async () => {
    const engine = start(`console.log('engine-ready line'); setTimeout(() => {}, 60000);`);

    const waited = await engine.waitForLine(/engine-ready/, 5000);

    expect(waited.ok).toBe(true);
    if (waited.ok) {
      expect(waited.line).toContain('engine-ready');
      expect(waited.elapsedMs).toBeGreaterThanOrEqual(0);
    }
    expect(engine.stdout).toContain('engine-ready');
  });

  it('resolves waitForExit with the exit code of a finished process', async () => {
    const engine = start(`console.log('bye');`);

    const result = await engine.waitForExit(5000);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.code).toBe(0);
      expect(result.timedOut).toBe(false);
      expect(result.wallMs).toBeGreaterThanOrEqual(0);
    }
  });

  it('waitForExit reports and kills a process that exceeds its timeout', async () => {
    const engine = start(`setTimeout(() => {}, 60000);`);

    const result = await engine.waitForExit(300);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.timedOut).toBe(true);
      // taskkill /F leaves the killed process reporting a non-zero code (1) on Windows.
      expect(result.code).not.toBe(0);
    }
  });

  it('waitForLine fails clearly when the process exits before the line appears', async () => {
    const engine = start(`console.log('something else');`);

    const result = await engine.waitForLine(/never-appears/, 2000);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/exited/);
    }
  });

  it('stop() kills the whole process tree on Windows', async () => {
    const hbDir = mkdtempSync(join(tmpdir(), 'cit6-tree-'));
    tempRoots.push(hbDir);
    const hbPath = join(hbDir, 'heartbeat.txt');

    const engine = start(TREE_SCRIPT, { HB: hbPath });
    const ready = await engine.waitForLine(/parent-ready pid=\d+ child=(\d+)/, 5000);
    expect(ready.ok).toBe(true);

    // The child is alive: the heartbeat file grows.
    await sleep(400);
    expect(existsSync(hbPath)).toBe(true);
    const grew1 = statSync(hbPath).size;
    await sleep(400);
    expect(statSync(hbPath).size).toBeGreaterThan(grew1);

    const stopped = await engine.stop();
    expect(stopped.ok).toBe(true);

    // The whole tree is dead: the heartbeat stops growing.
    await sleep(500);
    const frozen1 = statSync(hbPath).size;
    await sleep(600);
    expect(statSync(hbPath).size).toBe(frozen1);
  });

  it('stop() on an already exited process reports its code without error', async () => {
    const engine = start(`process.exit(7);`);
    await engine.waitForExit(5000);

    const stopped = await engine.stop();

    expect(stopped.ok).toBe(true);
    if (stopped.ok) {
      expect(stopped.code).toBe(7);
    }
  });

  it('reports a clear error when the executable is missing', async () => {
    const engine = new EngineProcess();
    const startResult = engine.start('cit6-definitely-missing-exe', []);
    if (!startResult.ok) {
      // Windows reports ENOENT synchronously from spawn in some cases; either
      // way every later call must fail clearly.
      expect(startResult.error).toMatch(/cit6-definitely-missing-exe/);
      return;
    }
    const waited = await engine.waitForLine(/anything/, 2000);
    expect(waited.ok).toBe(false);
    if (!waited.ok) {
      expect(waited.error).toMatch(/cit6-definitely-missing-exe/);
    }
  });
});
