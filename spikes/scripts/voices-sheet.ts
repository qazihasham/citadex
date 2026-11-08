import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readWavDurationSeconds } from '../src/audio';
import { loadConfig } from '../src/config';
import { buildVoicesSheet, type VoiceSheetCandidate } from '../src/voices-sheet';

const PRESET_MODEL = 'Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF';
const DESIGN_MODEL = 'Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF';

function candidateDetails(name: string): Pick<VoiceSheetCandidate, 'model' | 'seedOrPreset'> {
  const preset = /^preset-(.+)\.wav$/i.exec(name);
  if (preset) return { model: PRESET_MODEL, seedOrPreset: `preset: ${preset[1]}` };

  const design = /^design-([AB])-(\d+)\.wav$/i.exec(name);
  if (design) return { model: DESIGN_MODEL, seedOrPreset: `seed: ${design[2]}` };

  return { model: 'Unknown', seedOrPreset: '' };
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function main(): void {
  const config = loadConfig();
  const candidatesDir = join(config.workDir, 'voices', 'candidates');
  const resultsDir = join(process.cwd(), 'results');
  if (!existsSync(candidatesDir)) throw new Error(`candidate directory not found: ${candidatesDir}`);

  const candidates = readdirSync(candidatesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.wav'))
    .map((entry) => {
      const filePath = join(candidatesDir, entry.name);
      return {
        name: entry.name,
        ...candidateDetails(entry.name),
        durationSeconds: readWavDurationSeconds(readFileSync(filePath)),
        filePath,
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));

  const outputPath = join(resultsDir, `voices-candidates-${localDate(new Date())}.md`);
  writeFileSync(outputPath, buildVoicesSheet(candidates), 'utf8');
  console.log(JSON.stringify({ sheet: outputPath, candidateCount: candidates.length }, null, 2));
}

main();
