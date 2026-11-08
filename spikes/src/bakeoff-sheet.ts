import { basename } from 'node:path';

export type BakeoffScript = '2min' | '10min';
export type BakeoffModel = 'MOSS-TTSD' | 'VibeVoice 1.5B';

export interface BakeoffSample {
  number: number;
  sourceFile: string;
  model: BakeoffModel;
  script: BakeoffScript;
}

export interface BakeoffPlan {
  samples: BakeoffSample[];
  missing: string[];
}

export interface BakeoffSheetRow {
  number: number;
  script: BakeoffScript;
  durationSeconds: number;
  filePath: string;
}

const EXPECTED_RENDERS: Array<{ name: string; model: BakeoffModel; script: BakeoffScript }> = [
  { name: 'moss-2min.wav', model: 'MOSS-TTSD', script: '2min' },
  { name: 'vibevoice-2min.wav', model: 'VibeVoice 1.5B', script: '2min' },
  { name: 'moss-10min.wav', model: 'MOSS-TTSD', script: '10min' },
  { name: 'vibevoice-10min.wav', model: 'VibeVoice 1.5B', script: '10min' },
];

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const otherIndex = Math.floor(random() * (index + 1));
    [items[index], items[otherIndex]] = [items[otherIndex], items[index]];
  }
  return items;
}

export function planBakeoffSamples(sourceFiles: string[], random: () => number = Math.random): BakeoffPlan {
  const existingByName = new Map(sourceFiles.map((sourceFile) => [basename(sourceFile).toLowerCase(), sourceFile]));
  const samples: BakeoffSample[] = [];
  const missing: string[] = [];

  for (const script of ['2min', '10min'] as const) {
    const group = EXPECTED_RENDERS.filter((render) => render.script === script);
    const available = group.flatMap((render) => {
      const sourceFile = existingByName.get(render.name.toLowerCase());
      return sourceFile ? [{ sourceFile, model: render.model, script }] : [];
    });
    missing.push(...group.filter((render) => !existingByName.has(render.name.toLowerCase())).map((render) => render.name));
    for (const candidate of shuffle(available, random)) {
      samples.push({ number: samples.length + 1, ...candidate });
    }
  }

  return { samples, missing };
}

function cell(value: string): string {
  return value.replaceAll('|', '\\|').replaceAll('\r', ' ').replaceAll('\n', ' ');
}

export function buildBakeoffSheet(rows: BakeoffSheetRow[], missing: string[] = []): string {
  const missingScripts = new Set(missing.map((file) => file.toLowerCase().includes('10min') ? '10min' : '2min'));
  return [
    'Listen to each sample, then mark the three judgments and your preferred clip.',
    '',
    '| Sample | Script (2-minute or 10-minute) | Duration (seconds) | Full file path | Natural or AI-sounding | Speakers stay consistent (yes/no; if no, from when) | Preferred |',
    '| --- | --- | ---: | --- | --- | --- | --- |',
    ...rows.map((row) => `| sample-${row.number}.wav | ${row.script === '2min' ? '2-minute' : '10-minute'} | ${row.durationSeconds} | ${cell(row.filePath)} |  |  |  |`),
    ...[...missingScripts].map((script) => `One model's ${script === '2min' ? '2-minute' : '10-minute'} render failed, so that script has only one sample.`),
    '',
  ].join('\n');
}
