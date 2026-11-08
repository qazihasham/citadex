import { join } from 'node:path';
import { planHostCases, type HostsTestCase } from './hosts-test';

export interface StabilityVariant {
  id: string;
  requestOptions: readonly string[];
  trimReferences: boolean;
  settings: string;
}

export const STABILITY_VARIANTS: readonly StabilityVariant[] = [
  { id: 'base', requestOptions: [], trimReferences: false, settings: 'steps=20, guidance=1.3, greedy, seed=7' },
  { id: 'steps40', requestOptions: ['num_inference_steps=40'], trimReferences: false, settings: 'steps=40, guidance=1.3, greedy, seed=7' },
  { id: 'cfg2', requestOptions: ['guidance_scale=2.0'], trimReferences: false, settings: 'steps=20, guidance=2.0, greedy, seed=7' },
  { id: 'sample', requestOptions: ['do_sample=true', 'temperature=0.9', 'top_p=0.95'], trimReferences: false, settings: 'steps=20, guidance=1.3, sample, temperature=0.9, top_p=0.95, seed=7' },
  { id: 'trim10', requestOptions: [], trimReferences: true, settings: 'steps=20, guidance=1.3, greedy, seed=7, reference clips=10 s' },
  { id: 'combo', requestOptions: ['num_inference_steps=40', 'guidance_scale=2.0'], trimReferences: true, settings: 'steps=40, guidance=2.0, greedy, seed=7, reference clips=10 s' },
  { id: 'combo-sample', requestOptions: ['num_inference_steps=40', 'guidance_scale=2.0', 'do_sample=true', 'temperature=0.9', 'top_p=0.95'], trimReferences: true, settings: 'steps=40, guidance=2.0, sample, temperature=0.9, top_p=0.95, seed=7, reference clips=10 s' },
];

const STABILITY_CASES = [
  { id: '2host-2min', hosts: 2, script: 'two-host-2min.json' },
  { id: '4host-2min', hosts: 4, script: 'four-host-2min.json' },
] as const;

export interface StabilityArgs {
  variants: string[] | undefined;
  only: string | undefined;
  model: string | undefined;
  tag: string | undefined;
  voices: 'library' | 'provisional';
}

export function parseStabilityArgs(args: readonly string[]): StabilityArgs {
  const parsed: StabilityArgs = { variants: undefined, only: undefined, model: undefined, tag: undefined, voices: 'library' };
  const variants: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    const value = args[index + 1];
    if (option === '--variant' && value && STABILITY_VARIANTS.some(({ id }) => id === value)) { variants.push(value); index += 1; }
    else if (option === '--only' && value && !parsed.only && STABILITY_CASES.some(({ id }) => STABILITY_VARIANTS.some(({ id: variant }) => `${id}-${variant}` === value))) { parsed.only = value; index += 1; }
    else if (option === '--model' && value && !parsed.model) { parsed.model = value; index += 1; }
    else if (option === '--tag' && value && !parsed.tag && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value)) { parsed.tag = value; index += 1; }
    else if (option === '--voices' && value === 'provisional' && parsed.voices === 'library') { parsed.voices = 'provisional'; index += 1; }
    else throw new Error(`invalid voices:stability option near ${option ?? ''}`);
  }
  parsed.variants = variants.length ? variants : undefined;
  return parsed;
}

export function stabilityRenderId(testCase: string, variant: string, tag?: string): string {
  return [testCase, variant, tag].filter(Boolean).join('-');
}

export function stabilityRenderFileName(testCase: string, variant: string, tag?: string): string {
  return `${stabilityRenderId(testCase, variant, tag)}.wav`;
}

export function planStabilityHostCases(
  catalogue: { voices: readonly { id: string; name: string; reference: string }[] },
  libraryDir: string,
  provisionalDir: string,
  voices: 'library' | 'provisional',
): HostsTestCase[] {
  if (voices === 'provisional') return [{
    id: '2host-2min', hosts: 2, script: 'two-host-2min.json',
    voices: [
      { id: 'A', name: 'Maya', reference: 'A.wav' },
      { id: 'B', name: 'Theo', reference: 'B.wav' },
    ],
    voiceSamples: [join(provisionalDir, 'A.wav'), join(provisionalDir, 'B.wav')],
  }];
  return planHostCases(catalogue, libraryDir).filter(({ id }) => STABILITY_CASES.some((entry) => entry.id === id));
}

export function planStabilityVariants(): StabilityVariant[] {
  return STABILITY_VARIANTS.map((variant) => ({ ...variant, requestOptions: [...variant.requestOptions] }));
}

export interface StabilityRender {
  id: string;
  file: string;
  hosts: number;
  voices: string[];
  variant: string;
  settings: string;
  realTimeFactor: number | null;
  peakVramMiB: number | null;
  [key: string]: unknown;
}

export function mergeStabilityRenders<T extends { id: string }>(existing: readonly T[], incoming: readonly T[]): T[] {
  const byId = new Map(existing.map((render) => [render.id, render]));
  for (const render of incoming) byId.set(render.id, render);
  return [...byId.values()];
}

function cell(value: string): string {
  return value.replaceAll('|', '\\|').replaceAll('\r', ' ').replaceAll('\n', ' ');
}

export function buildStabilityListeningSheet(renders: readonly StabilityRender[], date: string): string {
  return [
    `# VibeVoice stability sweep · ${date}`,
    '',
    'Listen to the first minute of each render.',
    '',
    '| File | Hosts | Voices | Variant | Settings | RTF | Peak VRAM | Cracking / blending (none, some, a lot) |',
    '| --- | ---: | --- | --- | --- | ---: | ---: | --- |',
    ...renders.map((render) => `| ${cell(render.file)} | ${render.hosts} | ${cell(render.voices.join(', '))} | ${cell(render.variant)} | ${cell(render.settings)} | ${render.realTimeFactor ?? ''} | ${render.peakVramMiB === null ? '' : `${render.peakVramMiB} MiB`} |  |`),
    '',
  ].join('\n');
}

