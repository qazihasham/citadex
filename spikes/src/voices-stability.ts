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
];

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
