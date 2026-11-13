import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildPresenterArgs, buildPresenterResultsTable, isPresenterRunaway, maxSpeechSeconds, runPresenterModel, splitPresenterSentences, timingForSentence } from '../src/presenter';

const tempDirs: string[] = [];
afterEach(() => { for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function monoWav(seconds: number): Buffer {
  const bytes = seconds * 16_000 * 2;
  const wav = Buffer.alloc(44 + bytes);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + bytes, 4); wav.write('WAVE', 8);
  wav.write('fmt ', 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16_000, 24); wav.writeUInt32LE(32_000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(bytes, 40);
  return wav;
}

describe('splitPresenterSentences', () => {
  it('keeps e.g., decimals, and et al. inside their sentence', () => {
    expect(splitPresenterSentences('Use e.g. the 3.14 estimate from Smith et al. It is useful.'))
      .toEqual(['Use e.g. the 3.14 estimate from Smith et al.', 'It is useful.']);
  });
});

describe('buildPresenterArgs', () => {
  it('uses the spec-backed command shape for each candidate family', () => {
    const base = { modelDir: 'model', outputPath: 'out.wav', text: 'Hello.', seed: 8, voiceRef: 'ryan.wav', referenceText: 'Hi there.' };
    expect(buildPresenterArgs('higgs-v3-q8_0', base)).toEqual([
      '--task', 'tts', '--family', 'higgs_audio_tts', '--model', 'model', '--backend', 'cuda',
      '--voice-ref', 'ryan.wav', '--reference-text', 'Hi there.', '--request-option', 'seed=8', '--text', 'Hello.', '--out', 'out.wav',
    ]);
    expect(buildPresenterArgs('qwen3-1.7b-customvoice', base)).toEqual([
      '--task', 'tts', '--family', 'qwen3_tts', '--model', 'model', '--backend', 'cuda', '--voice-id', 'ryan',
      '--text', 'Hello.', '--language', 'en', '--seed', '8', '--out', 'out.wav',
    ]);
    expect(buildPresenterArgs('ming-3.0-0.5b', base)).toEqual([
      '--task', 'clon', '--family', 'ming3_tts', '--model', 'model', '--backend', 'cuda', '--voice-ref', 'ryan.wav',
      '--request-option', 'reference_text=Hi there.', '--request-option', 'seed=8', '--text', 'Hello.', '--out', 'out.wav',
    ]);
    expect(buildPresenterArgs('voxcpm2', base)).toEqual([
      '--task', 'clon', '--family', 'voxcpm2', '--model', 'model', '--backend', 'cuda',
      '--voice-ref', 'C:\\Citadex\\spike-work\\m2\\ryan-10s.wav',
      '--request-option', 'seed=8', '--text', 'Hello.', '--out', 'out.wav',
    ]);
    expect(buildPresenterArgs('chatterbox-turbo', base)).toEqual([
      '--task', 'tts', '--family', 'chatterbox_turbo', '--model', 'model', '--backend', 'cuda',
      '--text', 'Hello.', '--seed', '8', '--out', 'out.wav',
    ]);
    expect(buildPresenterArgs('phonon-31m', { ...base, backend: 'cpu' })).toEqual([
      '--task', 'tts', '--family', 'gradium_phonon', '--model', 'model', '--backend', 'cpu',
      '--text', 'Hello.', '--seed', '8', '--out', 'out.wav',
    ]);
  });
});

describe('presenter timing and runaway guard', () => {
  it('calculates the joined WAV interval from the previous audio duration', () => {
    expect(timingForSentence(2, 'A short line.', 4.25, 1.5, 1, false)).toEqual({
      index: 2, text: 'A short line.', startSeconds: 4.25, endSeconds: 5.75, retries: 1, runaway: false,
    });
  });

  it('flags speech over words divided by 1.4 plus three seconds, or a token-cap notice', () => {
    expect(maxSpeechSeconds('one two three four')).toBeCloseTo(4 / 1.4 + 3);
    expect(isPresenterRunaway('one two three four', 5.8, '')).toBe(false);
    expect(isPresenterRunaway('one two three four', 6, 'generation stopped: max_tokens reached')).toBe(true);
    expect(isPresenterRunaway('one two three four', 5.8, 'generation stopped at max_tokens')).toBe(true);
    expect(isPresenterRunaway('one two three four', 6.01, '')).toBe(true);
  });
});

describe('buildPresenterResultsTable', () => {
  it('shows every measurement and the 10.5 GB limit status in one table', () => {
    expect(buildPresenterResultsTable([{
      model: 'higgs-v3-q8_0', peakVramMiB: 10_000, wallTimeSeconds: 90, audioSeconds: 180, rtf: 0.5, runawayCount: 1,
    }])).toContain('| higgs-v3-q8_0 | 10000 MiB | 90.0 s | 180.0 s | 0.50 | 1 | within |');
    expect(buildPresenterResultsTable([{
      model: 'voxcpm2', peakVramMiB: 10_800, wallTimeSeconds: 95, audioSeconds: 180, rtf: 0.53, runawayCount: 0,
    }])).toContain('| voxcpm2 | 10800 MiB | 95.0 s | 180.0 s | 0.53 | 0 | over |');
  });
});

describe('runPresenterModel', () => {
  it('retries a runaway once, writes timings, and joins the selected WAV in order', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'presenter-test-'));
    tempDirs.push(dir);
    let calls = 0;
    const result = await runPresenterModel({
      model: 'chatterbox-turbo', modelDir: 'model', outputDir: dir, voiceRef: 'ryan.wav', referenceText: 'Hi.',
      sentences: ['A spoken sentence.', 'A second sentence.'], executable: 'fake-engine', env: {},
      runProcess: async (_command, args) => {
        calls += 1;
        const output = args[args.indexOf('--out') + 1]!;
        writeFileSync(output, monoWav(calls === 1 ? 8 : calls === 2 ? 2 : 1));
        return { code: 0, timedOut: false, stdout: calls === 1 ? 'max_tokens reached' : '', stderr: '', wallMs: 1200 };
      },
      createSampler: () => ({ start: async () => ({ ok: true }), stop: async () => ({ ok: true, sample: { baselineMiB: 1000, peakMiB: 2000, deltaMiB: 1000, sampleCount: 1 } }) }),
    });
    expect(calls).toBe(3);
    expect(result.timings).toEqual([
      { index: 0, text: 'A spoken sentence.', startSeconds: 0, endSeconds: 2, retries: 1, runaway: true },
      { index: 1, text: 'A second sentence.', startSeconds: 2, endSeconds: 3, retries: 0, runaway: false },
    ]);
    expect(readFileSync(join(dir, 'presenter.wav')).length).toBe(monoWav(3).length);
    expect(JSON.parse(readFileSync(join(dir, 'timings.json'), 'utf8'))).toEqual(result.timings);
    expect(result.result.runawayCount).toBe(1);
  });
});
