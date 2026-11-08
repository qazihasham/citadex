import { describe, expect, it } from 'vitest';
import { buildStabilityListeningSheet, mergeStabilityRenders, planStabilityVariants } from '../src/voices-stability';

describe('VibeVoice stability sweep', () => {
  it('plans the five variants with deterministic options and trimmed references only for trim10', () => {
    expect(planStabilityVariants()).toEqual([
      { id: 'base', requestOptions: [], trimReferences: false, settings: 'steps=20, guidance=1.3, greedy, seed=7' },
      { id: 'steps40', requestOptions: ['num_inference_steps=40'], trimReferences: false, settings: 'steps=40, guidance=1.3, greedy, seed=7' },
      { id: 'cfg2', requestOptions: ['guidance_scale=2.0'], trimReferences: false, settings: 'steps=20, guidance=2.0, greedy, seed=7' },
      { id: 'sample', requestOptions: ['do_sample=true', 'temperature=0.9', 'top_p=0.95'], trimReferences: false, settings: 'steps=20, guidance=1.3, sample, temperature=0.9, top_p=0.95, seed=7' },
      { id: 'trim10', requestOptions: [], trimReferences: true, settings: 'steps=20, guidance=1.3, greedy, seed=7, reference clips=10 s' },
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
