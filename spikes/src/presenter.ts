export function splitPresenterSentences(text: string): string[] {
  const protectedText = text.replace(/\be\.g\./giu, 'e\uE000g\uE000').replace(/\bet al\./giu, 'et al\uE000')
    .replace(/et al\uE000(?=\s+[A-Z])/giu, 'et al.');
  return protectedText
    .split(/(?<=[.!?])\s+(?=[A-Z“"'(])/u)
    .map((sentence) => sentence.replace(/\uE000/g, '.').trim())
    .filter(Boolean);
}

export const PRESENTER_MODELS = [
  { id: 'higgs-v3-q8_0', family: 'higgs_audio_tts', directory: 'Higgs-Audio-v3-TTS-4B-GGUF', backend: 'cuda' },
  { id: 'qwen3-1.7b-customvoice', family: 'qwen3_tts', directory: 'Qwen3-TTS-12Hz-1.7B-CustomVoice-GGUF', backend: 'cuda' },
  { id: 'ming-3.0-0.5b', family: 'ming3_tts', directory: 'Ming-3.0-TTS-0.5B-GGUF', backend: 'cuda' },
  { id: 'voxcpm2', family: 'voxcpm2', directory: 'VoxCPM2-GGUF', backend: 'cuda' },
  { id: 'chatterbox-turbo', family: 'chatterbox_turbo', directory: 'Chatterbox-Turbo-GGUF', backend: 'cuda' },
  { id: 'phonon-31m', family: 'gradium_phonon', directory: 'phonon-31m-en', backend: 'cpu' },
] as const;

// VoxCPM2's encoder rejects the 16 s Ryan clip, so it gets the first 10 s without a transcript.
export const VOXCPM2_VOICE_REF = 'C:\\Citadex\\spike-work\\m2\\ryan-10s.wav';

export type PresenterModelId = (typeof PRESENTER_MODELS)[number]['id'];

export interface PresenterArgsOptions {
  modelDir: string;
  outputPath: string;
  text: string;
  seed: number;
  voiceRef: string;
  referenceText: string;
  backend?: 'cuda' | 'cpu';
}

export function buildPresenterArgs(modelId: PresenterModelId, options: PresenterArgsOptions): string[] {
  const model = PRESENTER_MODELS.find(({ id }) => id === modelId);
  if (!model) throw new Error(`unknown Presenter model: ${modelId}`);
  const backend = options.backend ?? model.backend;
  const common = ['--family', model.family, '--model', options.modelDir, '--backend', backend];
  if (modelId === 'higgs-v3-q8_0') return [
    '--task', 'tts', ...common, '--voice-ref', options.voiceRef, '--reference-text', options.referenceText,
    '--request-option', `seed=${options.seed}`, '--text', options.text, '--out', options.outputPath,
  ];
  if (modelId === 'qwen3-1.7b-customvoice') return [
    '--task', 'tts', ...common, '--voice-id', 'ryan', '--text', options.text, '--language', 'en',
    '--seed', String(options.seed), '--out', options.outputPath,
  ];
  if (modelId === 'ming-3.0-0.5b') return [
    '--task', 'clon', ...common, '--voice-ref', options.voiceRef,
    '--request-option', `reference_text=${options.referenceText}`, '--request-option', `seed=${options.seed}`,
    '--text', options.text, '--out', options.outputPath,
  ];
  if (modelId === 'voxcpm2') return [
    '--task', 'clon', ...common, '--voice-ref', VOXCPM2_VOICE_REF,
    '--request-option', `seed=${options.seed}`,
    '--text', options.text, '--out', options.outputPath,
  ];
  return [
    '--task', 'tts', ...common, '--text', options.text, '--seed', String(options.seed), '--out', options.outputPath,
  ];
}

export function maxSpeechSeconds(text: string): number {
  const words = text.trim().split(/\s+/u).filter(Boolean).length;
  return words / 1.4 + 3;
}

export function isPresenterRunaway(text: string, audioSeconds: number, output: string): boolean {
  const tokenCap = /(?:max[_ ]tokens|token cap).{0,40}(?:reach|limit|stop|exhaust)|(?:reach|hit|stop|limit|exhaust).{0,40}(?:max[_ ]tokens|token cap)/iu.test(output);
  return audioSeconds > maxSpeechSeconds(text) || tokenCap;
}

export interface PresenterSentenceTiming {
  index: number;
  text: string;
  startSeconds: number;
  endSeconds: number;
  retries: number;
  runaway: boolean;
}

export function timingForSentence(
  index: number,
  text: string,
  startSeconds: number,
  audioSeconds: number,
  retries: number,
  runaway: boolean,
): PresenterSentenceTiming {
  return { index, text, startSeconds, endSeconds: startSeconds + audioSeconds, retries, runaway };
}

export interface PresenterModelResultRow {
  model: string;
  peakVramMiB: number | null;
  wallTimeSeconds: number | null;
  audioSeconds: number | null;
  rtf: number | null;
  runawayCount: number;
}

function displayMetric(value: number | null, unit = ''): string {
  return value === null ? 'n/a' : `${value.toFixed(1)}${unit}`;
}

export function buildPresenterResultsTable(rows: readonly PresenterModelResultRow[]): string {
  return [
    '# Presenter voice bake-off',
    '',
    '| Model | Peak VRAM | Time to generate | Audio length | RTF | Runaways | 10.5 GB rule |',
    '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
    ...rows.map(({ model, peakVramMiB, wallTimeSeconds, audioSeconds, rtf, runawayCount }) =>
      `| ${model} | ${peakVramMiB === null ? 'n/a' : `${Math.round(peakVramMiB)} MiB`} | ${displayMetric(wallTimeSeconds, ' s')} | ${displayMetric(audioSeconds, ' s')} | ${rtf === null ? 'n/a' : rtf.toFixed(2)} | ${runawayCount} | ${peakVramMiB === null ? 'n/a' : peakVramMiB > 10.5 * 1024 ? 'over' : 'within'} |`),
    '',
  ].join('\n');
}
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run, type RunOptions, type RunResult } from './proc';
import { readWavDurationSeconds } from './audio';
import { VramSampler, type VramSample, type VramStartResult, type VramStopResult } from './vram';


export interface PresenterSampler {
  start(): Promise<VramStartResult>;
  stop(): Promise<VramStopResult>;
}

export interface RunPresenterModelOptions {
  model: PresenterModelId;
  modelDir: string;
  outputDir: string;
  voiceRef: string;
  referenceText: string;
  sentences: readonly string[];
  executable: string;
  env: NodeJS.ProcessEnv;
  runProcess?: (command: string, args: string[], options?: RunOptions) => Promise<RunResult>;
  createSampler?: () => PresenterSampler;
}

export interface RunPresenterModelResult {
  timings: PresenterSentenceTiming[];
  result: PresenterModelResultRow & {
    wallTimeSeconds: number;
    audioSeconds: number;
    baselineVramMiB: number | null;
    peakVramAboveBaselineMiB: number | null;
    peakVramTotalMiB: number | null;
    loadTimeSeconds: number | null;
  };
}

interface WavChunks { format: Buffer; data: Buffer }

function readWavChunks(wav: Buffer): WavChunks {
  if (wav.length < 12 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('invalid WAV header: expected RIFF/WAVE');
  }
  let format: Buffer | undefined;
  let data: Buffer | undefined;
  for (let offset = 12; offset + 8 <= wav.length;) {
    const id = wav.toString('ascii', offset, offset + 4);
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > wav.length) throw new Error(`invalid WAV ${id} chunk: data exceeds file length`);
    if (id === 'fmt ') format = Buffer.from(wav.subarray(start, end));
    else if (id === 'data') data = Buffer.from(wav.subarray(start, end));
    offset = end + (size % 2);
  }
  if (!format || !data) throw new Error('invalid WAV: missing fmt or data chunk');
  return { format, data };
}

export function joinPresenterWavs(wavs: readonly Buffer[]): Buffer {
  if (wavs.length === 0) throw new Error('cannot join an empty WAV list');
  const chunks = wavs.map(readWavChunks);
  const format = chunks[0]!.format;
  if (chunks.some(({ format: other }) => !other.equals(format))) throw new Error('Presenter WAV formats do not match');
  const data = Buffer.concat(chunks.map(({ data: samples }) => samples));
  const padding = format.length % 2;
  const wav = Buffer.alloc(12 + 8 + format.length + padding + 8 + data.length + (data.length % 2));
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(format.length, 16);
  format.copy(wav, 20);
  const dataHeader = 20 + format.length + padding;
  wav.write('data', dataHeader);
  wav.writeUInt32LE(data.length, dataHeader + 4);
  data.copy(wav, dataHeader + 8);
  return wav;
}

function checkRunResult(result: RunResult, outputPath: string): void {
  if (result.timedOut) throw new Error(`audiocpp_cli timed out rendering ${outputPath}: ${result.stderr.trim()}`);
  if (result.code !== 0) throw new Error(`audiocpp_cli exited with code ${result.code}: ${(result.stderr || result.stdout).trim()}`);
}

export async function runPresenterModel(options: RunPresenterModelOptions): Promise<RunPresenterModelResult> {
  const runProcess = options.runProcess ?? run;
  const createSampler = options.createSampler ?? (() => new VramSampler());
  const requestDir = join(options.outputDir, '.requests');
  mkdirSync(requestDir, { recursive: true });
  const timings: PresenterSentenceTiming[] = [];
  const selectedWavs: Buffer[] = [];
  let wallMs = 0;
  let audioSeconds = 0;
  let baselineVramMiB: number | null = null;
  let peakVramAboveBaselineMiB: number | null = null;
  let peakVramTotalMiB: number | null = null;

  try {
    for (const [index, text] of options.sentences.entries()) {
      let attempts = 0;
      let runaway = false;
      let selected: Buffer | undefined;
      let selectedSeconds = 0;
      for (;;) {
        const outputPath = join(requestDir, `sentence-${String(index).padStart(3, '0')}-${attempts}.wav`);
        const args = buildPresenterArgs(options.model, {
          modelDir: options.modelDir,
          outputPath,
          text,
          seed: 701 + index * 31 + attempts * 1_000_003,
          voiceRef: options.voiceRef,
          referenceText: options.referenceText,
        });
        const sampler = createSampler();
        const started = await sampler.start();
        if (!started.ok) throw new Error(started.error);
        let processResult: RunResult;
        let sample: VramSample | null = null;
        try {
          processResult = await runProcess(options.executable, args, {
            cwd: options.executable.replace(/[\\/][^\\/]+$/, ''),
            env: options.env,
            timeoutMs: 3_600_000,
          });
        } finally {
          const stopped = await sampler.stop();
          if (!stopped.ok) throw new Error(stopped.error);
          sample = stopped.sample;
        }
        wallMs += processResult!.wallMs;
        baselineVramMiB = baselineVramMiB === null ? sample!.baselineMiB : Math.min(baselineVramMiB, sample!.baselineMiB);
        peakVramTotalMiB = peakVramTotalMiB === null ? sample!.peakMiB : Math.max(peakVramTotalMiB, sample!.peakMiB);
        peakVramAboveBaselineMiB = peakVramAboveBaselineMiB === null ? sample!.deltaMiB : Math.max(peakVramAboveBaselineMiB, sample!.deltaMiB);
        checkRunResult(processResult!, outputPath);
        const output = processResult!.stdout + '\n' + processResult!.stderr;
        const wav = readFileSync(outputPath);
        const duration = readWavDurationSeconds(wav);
        const thisRunaway = isPresenterRunaway(text, duration, output);
        runaway ||= thisRunaway;
        if (thisRunaway && attempts === 0) {
          attempts += 1;
          continue;
        }
        selected = wav;
        selectedSeconds = duration;
        break;
      }
      if (!selected) throw new Error(`audiocpp_cli did not create WAV for sentence ${index + 1}`);
      timings.push(timingForSentence(index, text, audioSeconds, selectedSeconds, attempts, runaway));
      selectedWavs.push(selected);
      audioSeconds += selectedSeconds;
    }
    writeFileSync(join(options.outputDir, 'presenter.wav'), joinPresenterWavs(selectedWavs));
    writeFileSync(join(options.outputDir, 'timings.json'), `${JSON.stringify(timings, null, 2)}\n`, 'utf8');
    const result = {
      model: options.model,
      wallTimeSeconds: wallMs / 1000,
      audioSeconds,
      rtf: audioSeconds === 0 ? null : wallMs / 1000 / audioSeconds,
      peakVramMiB: peakVramTotalMiB,
      runawayCount: timings.filter(({ runaway }) => runaway).length,
      baselineVramMiB,
      peakVramAboveBaselineMiB,
      peakVramTotalMiB,
      loadTimeSeconds: null,
    };
    writeFileSync(join(options.outputDir, 'result.json'), `${JSON.stringify(result, null, 2)}\n`, 'utf8');
    return { timings, result };
  } finally {
    rmSync(requestDir, { recursive: true, force: true });
  }
}
