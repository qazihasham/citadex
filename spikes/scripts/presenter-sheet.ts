import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRESENTER_MODELS } from '../src/presenter';
import { buildPresenterSheet, type PresenterSheetFinalist } from '../src/presenter-sheet';
import { loadConfig } from '../src/config';

const MAX_PEAK_VRAM_MIB = 10.5 * 1024;
const SEED = 197;

function finalistIds(args: string[]): string[] {
  const index = args.indexOf('--finalists');
  if (index < 0 || !args[index + 1]) throw new Error('usage: presenter:sheet -- --finalists model-a,model-b,model-c');
  const ids = args[index + 1]!.split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.length < 1 || ids.length > 3 || new Set(ids).size !== ids.length) throw new Error('provide one to three unique finalists');
  const validIds = new Set<string>(PRESENTER_MODELS.map(({ id }) => id));
  for (const id of ids) if (!validIds.has(id)) throw new Error(`unknown Presenter model: ${id}`);
  return ids;
}

function main(): void {
  const config = loadConfig();
  const ids = finalistIds(process.argv.slice(2));
  const presenterDir = join(config.workDir, 'm2', 'presenter');
  const finalists: PresenterSheetFinalist[] = ids.map((model) => {
    const modelDir = join(presenterDir, model);
    const resultPath = join(modelDir, 'result.json');
    if (!existsSync(resultPath)) throw new Error(`missing Presenter result: ${resultPath}`);
    const result = JSON.parse(readFileSync(resultPath, 'utf8')) as { peakVramMiB?: number | null; runawayCount?: number };
    if (typeof result.peakVramMiB !== 'number' || result.peakVramMiB > MAX_PEAK_VRAM_MIB) {
      throw new Error(`Presenter finalist is over the 10.5 GB peak limit or has no peak measurement: ${model}`);
    }
    if (typeof result.runawayCount !== 'number' || result.runawayCount > 2) {
      throw new Error(`Presenter finalist has more than 2 runaways or no runaway measurement: ${model}`);
    }
    const audioPath = ['presenter.wav', 'joined.wav'].map((name) => join(modelDir, name)).find(existsSync);
    if (!audioPath) throw new Error(`missing Presenter WAV for ${model}`);
    return { model, audioPath };
  });

  const sheet = buildPresenterSheet(finalists, SEED);
  const outputPath = join(presenterDir, 'sheet.html');
  const keyPath = join(presenterDir, 'sheet-key.json');
  mkdirSync(presenterDir, { recursive: true });
  for (const { label, audioPath } of sheet.players) copyFileSync(audioPath, join(presenterDir, `audio-${label}.wav`));
  writeFileSync(outputPath, sheet.html, 'utf8');
  writeFileSync(keyPath, `${JSON.stringify(sheet.key, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ sheet: outputPath, key: keyPath, playerCount: sheet.players.length }, null, 2));
}

main();
