import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export interface HostsTestVoice {
  id: string;
  name: string;
  reference: string;
}

export interface HostsTestCase {
  id: string;
  hosts: 2 | 3 | 4;
  script: string;
  voices: HostsTestVoice[];
  voiceSamples: string[];
}

export interface HostCaseMeasurement {
  hosts: 2 | 3 | 4;
  peakVramTotalMiB: number | null;
}

export interface HostCountPeak {
  hosts: 2 | 3 | 4;
  peakVramTotalMiB: number | null;
}

const DEFAULT_LINE_UP_VOICE_IDS = ['theo', 'maya', 'ethan', 'isla'] as const;
const CASES = [
  { id: '2host-2min', hosts: 2, script: 'two-host-2min.json' },
  { id: '3host-2min', hosts: 3, script: 'three-host-2min.json' },
  { id: '4host-2min', hosts: 4, script: 'four-host-2min.json' },
  { id: '4host-10min', hosts: 4, script: 'four-host-10min.json' },
] as const;

export function planHostCases(
  catalogue: { voices: readonly HostsTestVoice[] },
  libraryDir: string,
  _scriptsDir?: string,
): HostsTestCase[] {
  const voices = DEFAULT_LINE_UP_VOICE_IDS.map((id) => {
    const voice = catalogue.voices.find((entry) => entry.id === id);
    if (!voice) throw new Error(`Voice library catalogue is missing Voice ${id}`);
    return voice;
  });
  return CASES.map(({ id, hosts, script }) => {
    const selected = voices.slice(0, hosts);
    return {
      id,
      hosts,
      script,
      voices: selected,
      voiceSamples: selected.map(({ reference }) => join(libraryDir, reference)),
    };
  });
}

export function buildHostCountTable(cases: readonly HostCaseMeasurement[]): HostCountPeak[] {
  return ([2, 3, 4] as const).map((hosts) => {
    const peaks = cases.filter((entry) => entry.hosts === hosts)
      .map(({ peakVramTotalMiB }) => peakVramTotalMiB)
      .filter((peak): peak is number => peak !== null && Number.isFinite(peak));
    return { hosts, peakVramTotalMiB: peaks.length ? Math.max(...peaks) : null };
  });
}

export interface TrimmedReferencePlan {
  source: string;
  output: string;
  seconds: number;
}

export function planTrimmedReferences(references: readonly string[], outputDir: string, seconds: number): TrimmedReferencePlan[] {
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('trim duration must be a positive number of seconds');
  return references.map((source) => ({
    source,
    output: join(outputDir, `${basename(dirname(source))}-reference.wav`),
    seconds,
  }));
}

export function trimWavFile(source: string, output: string, seconds: number): void {
  const wav = readFileSync(source);
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`invalid WAV header: ${source}`);
  }
  let byteRate: number | undefined;
  let dataStart = -1;
  let dataSizeOffset = -1;
  let dataSize = 0;
  for (let offset = 12; offset + 8 <= wav.length;) {
    const id = wav.toString('ascii', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === 'fmt ' && size >= 12) byteRate = wav.readUInt32LE(start + 8);
    if (id === 'data') { dataStart = start; dataSizeOffset = offset + 4; dataSize = size; break; }
    offset = start + size + (size % 2);
  }
  if (!byteRate || dataStart < 0) throw new Error(`invalid WAV: missing fmt or data chunk: ${source}`);
  const clippedSize = Math.min(dataSize, Math.floor(seconds * byteRate));
  const outputWav = Buffer.from(wav.subarray(0, dataStart + clippedSize));
  outputWav.writeUInt32LE(clippedSize, dataSizeOffset);
  outputWav.writeUInt32LE(outputWav.length - 8, 4);
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, outputWav);
}

export interface ListeningCase {
  id: string;
  hosts: number;
  voices: readonly string[];
}

export function buildHostsListeningSheet(cases: readonly ListeningCase[], date: string): string {
  const rows = cases.filter(({ hosts }) => hosts >= 3).map(({ id, hosts, voices }) => {
    const mapping = voices.map((voice, index) => `Host ${index + 1} = ${voice}`).join('; ');
    return `| ${id}.wav | ${hosts} | ${mapping} |  |  |`;
  });
  return [
    `# Hosts test listening sheet · ${date}`,
    '',
    '| Render | Hosts | Host-to-Voice mapping | Voices stay distinct (yes/no; if no, which Hosts and from when) | Sounds natural |',
    '| --- | ---: | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}

export function copyTrimmedReferences(plans: readonly TrimmedReferencePlan[]): string[] {
  return plans.map(({ source, output, seconds }) => {
    trimWavFile(source, output, seconds);
    return output;
  });
}
