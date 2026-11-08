import { describe, expect, it } from 'vitest';
import { buildBakeoffSheet, planBakeoffSamples } from '../src/bakeoff-sheet';

describe('planBakeoffSamples', () => {
  it('groups by script and numbers samples across the sheet', () => {
    const plan = planBakeoffSamples([
      'vibevoice-10min.wav',
      'moss-2min.wav',
      'vibevoice-2min.wav',
    ], () => 0.5);

    expect(plan.samples.map(({ number, sourceFile, script }) => ({ number, sourceFile, script }))).toEqual([
      { number: 1, sourceFile: 'moss-2min.wav', script: '2min' },
      { number: 2, sourceFile: 'vibevoice-2min.wav', script: '2min' },
      { number: 3, sourceFile: 'vibevoice-10min.wav', script: '10min' },
    ]);
  });

  it('uses the injected random function to shuffle within a script group deterministically', () => {
    const plan = planBakeoffSamples([
      'moss-2min.wav',
      'vibevoice-2min.wav',
      'vibevoice-10min.wav',
    ], () => 0);

    expect(plan.samples.map(({ sourceFile }) => sourceFile)).toEqual([
      'vibevoice-2min.wav',
      'moss-2min.wav',
      'vibevoice-10min.wav',
    ]);
  });

  it('reports missing renders without dropping the samples that exist', () => {
    const plan = planBakeoffSamples(['vibevoice-2min.wav', 'vibevoice-10min.wav'], () => 0.5);

    expect(plan.samples.map(({ number, script }) => ({ number, script }))).toEqual([
      { number: 1, script: '2min' },
      { number: 2, script: '10min' },
    ]);
    expect(plan.missing).toEqual(['moss-2min.wav', 'moss-10min.wav']);
  });

  it('builds a blind listening sheet with empty verdict fields and no model or source names', () => {
    const sheet = buildBakeoffSheet([
      { number: 1, script: '2min', durationSeconds: 121.5, filePath: 'C:/blind/sample-1.wav' },
      { number: 2, script: '10min', durationSeconds: 600, filePath: 'C:/blind/sample-2.wav' },
    ], ['moss-10min.wav']);

    expect(sheet).toContain('| Sample | Script (2-minute or 10-minute) | Duration (seconds) |');
    expect(sheet).toContain('| sample-1.wav | 2-minute | 121.5 | C:/blind/sample-1.wav |  |  |  |');
    expect(sheet).toContain("One model's 10-minute render failed, so that script has only one sample.");
    expect(sheet.toLowerCase()).not.toMatch(/moss|vibevoice/);
  });
});
