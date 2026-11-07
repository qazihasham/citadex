import { loadConfig } from '../src/config';
import { VramSampler } from '../src/vram';
import { queryGpuInfo, writeResult } from '../src/results';

const DURATION_MS = 3000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  const config = loadConfig();
  console.log('config ok');
  console.log(`  modelsDir:   ${config.modelsDir}`);
  console.log(`  runtimesDir: ${config.runtimesDir}`);
  console.log(`  workDir:     ${config.workDir}`);

  const gpu = await queryGpuInfo();
  console.log(`gpu: ${gpu.name} (driver ${gpu.driver})`);

  console.log(`sampling idle VRAM for ${DURATION_MS / 1000} seconds...`);
  const sampler = new VramSampler();
  const start = await sampler.start();
  if (!start.ok) {
    console.error(start.error);
    process.exitCode = 1;
    return;
  }
  await sleep(DURATION_MS);
  const stop = await sampler.stop();
  if (!stop.ok) {
    console.error(stop.error);
    process.exitCode = 1;
    return;
  }

  const { baselineMiB, peakMiB, deltaMiB, sampleCount } = stop.sample;
  console.log(`  baseline: ${baselineMiB} MiB`);
  console.log(`  peak:     ${peakMiB} MiB`);
  console.log(`  delta:    ${deltaMiB} MiB over ${sampleCount} samples`);

  const written = await writeResult(
    'smoke-vram',
    { baselineMiB, peakMiB, deltaMiB, sampleCount, durationMs: DURATION_MS, intervalMs: 200 },
    { gpu },
  );
  console.log(`wrote ${written.jsonPath}`);
  console.log(`wrote ${written.markdownPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
