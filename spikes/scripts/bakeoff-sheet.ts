import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readWavDurationSeconds } from '../src/audio';
import { loadConfig } from '../src/config';
import { buildBakeoffSheet, planBakeoffSamples, type BakeoffSample } from '../src/bakeoff-sheet';

const EXPECTED_RENDERS = [
  'moss-2min.wav',
  'vibevoice-2min.wav',
  'moss-10min.wav',
  'vibevoice-10min.wav',
];

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function main(): void {
  const config = loadConfig();
  const bakeoffDir = join(config.workDir, 'voices', 'bakeoff');
  const blindDir = join(bakeoffDir, 'blind');
  const resultsDir = join(process.cwd(), 'results');
  mkdirSync(blindDir, { recursive: true });

  for (const name of readdirSync(blindDir)) {
    if (/^sample-.*\.wav$/i.test(name)) unlinkSync(join(blindDir, name));
  }

  const sourceFiles = EXPECTED_RENDERS
    .map((name) => join(bakeoffDir, name))
    .filter((filePath) => existsSync(filePath));
  const plan = planBakeoffSamples(sourceFiles);
  const keyedSamples: BakeoffSample[] = [];
  const sheetRows = plan.samples.map((sample) => {
    const blindPath = join(blindDir, `sample-${sample.number}.wav`);
    copyFileSync(sample.sourceFile, blindPath);
    keyedSamples.push(sample);
    return {
      number: sample.number,
      script: sample.script,
      durationSeconds: readWavDurationSeconds(readFileSync(blindPath)),
      filePath: blindPath,
    };
  });

  const keyPath = join(blindDir, 'key.json');
  writeFileSync(keyPath, JSON.stringify({
    samples: keyedSamples.map(({ number, sourceFile, model, script }) => ({ number, sourceFile, model, script })),
    missing: plan.missing.map((name) => join(bakeoffDir, name)),
  }, null, 2), 'utf8');

  const sheetPath = join(resultsDir, `voices-bakeoff-${localDate(new Date())}.md`);
  writeFileSync(sheetPath, buildBakeoffSheet(sheetRows, plan.missing), 'utf8');
  console.log(JSON.stringify({ sheet: sheetPath, key: keyPath, sampleCount: keyedSamples.length }, null, 2));
}

main();
