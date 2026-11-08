import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { buildStabilityListeningSheet, mergeStabilityRenders, parseStabilityArgs, planStabilityHostCases, planStabilityVariants, stabilityRenderId, stabilityRenderFileName } from '../src/voices-stability';

describe('VibeVoice stability sweep', () => {
  it('plans the seven variants with deterministic options and trimmed references for trim10 and combo variants', () => {
    expect(planStabilityVariants()).toEqual([
      { id: 'base', requestOptions: [], trimReferences: false, settings: 'steps=20, guidance=1.3, greedy, seed=7' },
      { id: 'steps40', requestOptions: ['num_inference_steps=40'], trimReferences: false, settings: 'steps=40, guidance=1.3, greedy, seed=7' },
      { id: 'cfg2', requestOptions: ['guidance_scale=2.0'], trimReferences: false, settings: 'steps=20, guidance=2.0, greedy, seed=7' },
      { id: 'sample', requestOptions: ['do_sample=true', 'temperature=0.9', 'top_p=0.95'], trimReferences: false, settings: 'steps=20, guidance=1.3, sample, temperature=0.9, top_p=0.95, seed=7' },
      { id: 'trim10', requestOptions: [], trimReferences: true, settings: 'steps=20, guidance=1.3, greedy, seed=7, reference clips=10 s' },
      { id: 'combo', requestOptions: ['num_inference_steps=40', 'guidance_scale=2.0'], trimReferences: true, settings: 'steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s' },
      { id: 'combo-sample', requestOptions: ['num_inference_steps=40', 'guidance_scale=2.0', 'do_sample=true', 'temperature=0.9', 'top_p=0.95'], trimReferences: true, settings: 'steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s' },
    ]);
  });

  it('parses repeatable variant filters and model, tag, and provisional voice options', () => {
    expect(parseStabilityArgs(['--variant', 'combo', '--variant', 'base', '--model', 'VibeVoice-7B-Q6_K-GGUF', '--tag', 'q6', '--voices', 'provisional'])).toEqual({
      variants: ['combo', 'base'], only: undefined, model: 'VibeVoice-7B-Q6_K-GGUF', tag: 'q6', voices: 'provisional',
    });
    expect(parseStabilityArgs(['--only', '2host-2min-combo'])).toEqual({ variants: undefined, only: '2host-2min-combo', model: undefined, tag: undefined, voices: 'library' });
    expect(parseStabilityArgs([])).toEqual({ variants: undefined, only: undefined, model: undefined, tag: undefined, voices: 'library' });
    expect(() => parseStabilityArgs(['--variant', 'unknown'])).toThrow(/variant/);
    expect(() => parseStabilityArgs(['--only', '4host-2min-invalid'])).toThrow(/only/);
  });

  it('includes the tag in render ids and filenames only when provided', () => {
    expect(stabilityRenderId('2host-2min', 'combo', 'q6')).toBe('2host-2min-combo-q6');
    expect(stabilityRenderId('2host-2min', 'combo')).toBe('2host-2min-combo');
    expect(stabilityRenderFileName('2host-2min', 'combo', 'q6')).toBe('2host-2min-combo-q6.wav');
    expect(stabilityRenderFileName('2host-2min', 'combo')).toBe('2host-2min-combo.wav');
  });

  it('plans provisional references in A then B order and only the 2-Host case', () => {
    expect(planStabilityHostCases({ voices: [] }, 'C:/voices/library', 'C:/voices/hosts-provisional', 'provisional')).toEqual([
      { id: '2host-2min', hosts: 2, script: 'two-host-2min.json', voices: [{ id: 'A', name: 'Maya', reference: 'A.wav' }, { id: 'B', name: 'Theo', reference: 'B.wav' }], voiceSamples: [join('C:/voices/hosts-provisional', 'A.wav'), join('C:/voices/hosts-provisional', 'B.wav')] },
    ]);
  });

  it('merges new render records by id without dropping other renders', () => {
    expect(mergeStabilityRenders(
      [{ id: '2host-2min-base', wallTimeMs: 10 }, { id: '4host-2min-base', wallTimeMs: 20 }],
      [{ id: '2host-2min-base', wallTimeMs: 11 }, { id: '2host-2min-cfg2', wallTimeMs: 12 }],
    )).toEqual([
      { id: '2host-2min-base', wallTimeMs: 11 },
      { id: '4host-2min-base', wallTimeMs: 20 },
      { id: '2host-2min-cfg2', wallTimeMs: 12 },
    ]);
  });

  it('builds one blank review row per render with settings and a first-minute listening note', () => {
    const sheet = buildStabilityListeningSheet([{
      id: '4host-2min-cfg2', file: 'C:/Citadex/spike-work/voices/stability/4host-2min-cfg2.wav', hosts: 4,
      voices: ['Theo', 'Maya', 'Ethan', 'Isla'], variant: 'cfg2', settings: 'steps=20, guidance=2.0, greedy, seed=7', realTimeFactor: 0.5, peakVramMiB: 9000,
    }], '2026-11-09');
    expect(sheet).toContain('Listen to the first minute of each render.');
    expect(sheet).toContain('| C:/Citadex/spike-work/voices/stability/4host-2min-cfg2.wav | 4 | Theo, Maya, Ethan, Isla | cfg2 | steps=20, guidance=2.0, greedy, seed=7 | 0.5 | 9000 MiB |  |');
    expect(sheet).toContain('Cracking / blending (none, some, a lot)');
  });
});
