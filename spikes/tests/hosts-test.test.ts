import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import {
  buildHostCountTable,
  buildHostsListeningSheet,
  planHostCases,
  planTrimmedReferences,
} from '../src/hosts-test';

const catalogue = {
  voices: [
    { id: 'theo', name: 'Theo', reference: 'theo/reference.wav' },
    { id: 'maya', name: 'Maya', reference: 'maya/reference.wav' },
    { id: 'ethan', name: 'Ethan', reference: 'ethan/reference.wav' },
    { id: 'isla', name: 'Isla', reference: 'isla/reference.wav' },
  ],
};

describe('Host-count measurement planning', () => {
  it('plans each case with Default Line-up Voices and reference samples in Host order', () => {
    const cases = planHostCases(catalogue, 'C:/voices/library', 'C:/scripts');
    expect(cases.map(({ id, hosts, script, voices, voiceSamples }) => ({
      id, hosts, script, voices: voices.map(({ name }) => name), voiceSamples,
    }))).toEqual([
      { id: '2host-2min', hosts: 2, script: 'two-host-2min.json', voices: ['Theo', 'Maya'], voiceSamples: [join('C:/voices/library', 'theo/reference.wav'), join('C:/voices/library', 'maya/reference.wav')] },
      { id: '3host-2min', hosts: 3, script: 'three-host-2min.json', voices: ['Theo', 'Maya', 'Ethan'], voiceSamples: [join('C:/voices/library', 'theo/reference.wav'), join('C:/voices/library', 'maya/reference.wav'), join('C:/voices/library', 'ethan/reference.wav')] },
      { id: '4host-2min', hosts: 4, script: 'four-host-2min.json', voices: ['Theo', 'Maya', 'Ethan', 'Isla'], voiceSamples: [join('C:/voices/library', 'theo/reference.wav'), join('C:/voices/library', 'maya/reference.wav'), join('C:/voices/library', 'ethan/reference.wav'), join('C:/voices/library', 'isla/reference.wav')] },
      { id: '4host-10min', hosts: 4, script: 'four-host-10min.json', voices: ['Theo', 'Maya', 'Ethan', 'Isla'], voiceSamples: [join('C:/voices/library', 'theo/reference.wav'), join('C:/voices/library', 'maya/reference.wav'), join('C:/voices/library', 'ethan/reference.wav'), join('C:/voices/library', 'isla/reference.wav')] },
    ]);
  });

  it('uses the highest total VRAM peak across cases for each Host count', () => {
    expect(buildHostCountTable([
      { hosts: 2, peakVramTotalMiB: 4000 },
      { hosts: 4, peakVramTotalMiB: 9000 },
      { hosts: 2, peakVramTotalMiB: 5200 },
      { hosts: 3, peakVramTotalMiB: null },
    ])).toEqual([
      { hosts: 2, peakVramTotalMiB: 5200 },
      { hosts: 3, peakVramTotalMiB: null },
      { hosts: 4, peakVramTotalMiB: 9000 },
    ]);
  });

  it('plans trimmed copies for only the case references and keeps Host order', () => {
    expect(planTrimmedReferences([
      join('C:/library', 'theo/reference.wav'), join('C:/library', 'maya/reference.wav'),
    ], 'C:/work/voices/hosts-test/trimmed', 10)).toEqual([
      { source: join('C:/library', 'theo/reference.wav'), output: join('C:/work/voices/hosts-test/trimmed', 'theo-reference.wav'), seconds: 10 },
      { source: join('C:/library', 'maya/reference.wav'), output: join('C:/work/voices/hosts-test/trimmed', 'maya-reference.wav'), seconds: 10 },
    ]);
  });

  it('builds a listening sheet for 3- and 4-Host cases with blank review fields', () => {
    const sheet = buildHostsListeningSheet([
      { id: '2host-2min', hosts: 2, voices: ['Theo', 'Maya'] },
      { id: '3host-2min', hosts: 3, voices: ['Theo', 'Maya', 'Ethan'] },
      { id: '4host-2min', hosts: 4, voices: ['Theo', 'Maya', 'Ethan', 'Isla'] },
    ], '2026-11-08');
    expect(sheet).toContain('3host-2min.wav');
    expect(sheet).toContain('4host-2min.wav');
    expect(sheet).not.toContain('2host-2min.wav');
    expect(sheet).toContain('Voices stay distinct (yes/no; if no, which Hosts and from when)');
    expect(sheet).toContain('Host 1 = Theo');
    expect(sheet).toContain('| 3host-2min.wav | 3 | Host 1 = Theo; Host 2 = Maya; Host 3 = Ethan |  |  |');
  });
});
