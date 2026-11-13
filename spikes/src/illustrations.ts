export interface IllustrationSubject {
  id: string;
  text: string;
}

export interface IllustrationStyle {
  id: string;
  phrase: string;
}

export interface IllustrationPrompts {
  subjects: IllustrationSubject[];
  styles: IllustrationStyle[];
  suffix: string;
  seedBase: number;
}

export interface IllustrationJob {
  subject: IllustrationSubject;
  style: IllustrationStyle;
  seed: number;
  model: IllustrationModel;
}

export interface IllustrationSheetItem {
  styleId: string;
  styleName: string;
  subjectId: string;
  subjectName: string;
  model: IllustrationModel;
  imagePath: string;
  seconds: number;
}

export interface IllustrationSize {
  width: number;
  height: number;
}

export type IllustrationModel = 'Z-Image Turbo' | 'FLUX.2 klein 4B';
export const ILLUSTRATION_MODELS: readonly IllustrationModel[] = ['Z-Image Turbo', 'FLUX.2 klein 4B'];

export type IllustrationServerExit =
  | { ok: true; code: number | null; timedOut: boolean; wallMs: number }
  | { ok: false; error: string };

export async function waitForIllustrationServer(
  readiness: Promise<{ ok: true } | { ok: false; error: string }>,
  exit: Promise<IllustrationServerExit>,
): Promise<void> {
  const result = await Promise.race([
    readiness.then((value) => ({ source: 'readiness' as const, value })),
    exit.then((value) => ({ source: 'exit' as const, value })),
  ]);
  if (result.source === 'readiness') {
    if (!result.value.ok) throw new Error(result.value.error);
    return;
  }
  if (!result.value.ok) throw new Error(result.value.error);
  if (result.value.timedOut) throw new Error('sd-server did not become ready before the startup timeout');
  throw new Error(`sd-server exited with code ${result.value.code} before becoming ready`);
}

export async function runIllustrationGenerationSequence<Job>(
  jobs: readonly Job[],
  warmup: () => Promise<number>,
  generate: (job: Job) => Promise<number>,
): Promise<{ loadMs: number; imageTimings: number[] }> {
  const loadMs = await warmup();
  const imageTimings: number[] = [];
  for (const job of jobs) imageTimings.push(await generate(job));
  return { loadMs, imageTimings };
}

export function assertIllustrationImageCount(model: IllustrationModel, planned: number, generated: number): void {
  if (generated !== planned) throw new Error(`${model} generated ${generated} of ${planned} planned images`);
}

export function buildIllustrationPrompt(subject: string, stylePhrase: string, suffix: string): string {
  return [subject, stylePhrase, suffix].map((part) => part.trim()).filter(Boolean).join(', ');
}

export function planIllustrationJobs(prompts: IllustrationPrompts, selectedStyleIds?: readonly string[]): IllustrationJob[] {
  const selected = selectedStyleIds ? new Set(selectedStyleIds) : null;
  const styles = prompts.styles.filter(({ id }) => selected === null || selected.has(id));
  const unknown = selectedStyleIds?.filter((id) => !prompts.styles.some((style) => style.id === id)) ?? [];
  if (unknown.length > 0) throw new Error(`unknown Illustration styles: ${unknown.join(', ')}`);
  return styles.flatMap((style) => prompts.subjects.flatMap((subject, subjectIndex) =>
    ILLUSTRATION_MODELS.map((model) => ({ subject, style, model, seed: prompts.seedBase + subjectIndex })),
  ));
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function buildIllustrationSheet(items: readonly IllustrationSheetItem[], size: IllustrationSize): string {
  const styles = [...new Map(items.map((item) => [item.styleId, item.styleName])).entries()];
  const subjects = [...new Map(items.map((item) => [item.subjectId, item.subjectName])).entries()];
  const columns = subjects.flatMap(([id, name]) => ILLUSTRATION_MODELS.map((model) =>
    `<th scope="col">${escapeHtml(name)} · ${escapeHtml(model)}</th>`,
  ));
  const rows = styles.map(([styleId, styleName]) => {
    const cells = subjects.flatMap(([subjectId]) => ILLUSTRATION_MODELS.map((model) => {
      const item = items.find((candidate) => candidate.styleId === styleId && candidate.subjectId === subjectId && candidate.model === model);
      return item
        ? `<td><figure><img loading="lazy" src="${escapeHtml(item.imagePath)}" alt="${escapeHtml(item.subjectName)} in ${escapeHtml(styleName)} style, ${escapeHtml(model)}"><figcaption>${item.seconds.toFixed(1)} s</figcaption></figure></td>`
        : '<td>Generation failed</td>';
    }));
    return `<tr><th scope="row">${escapeHtml(styleName)}</th>${cells.join('')}</tr>`;
  });
  return [
    '<!doctype html>',
    '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Illustration model comparison</title>',
    `<style>body{font-family:system-ui,sans-serif;margin:1rem}h1{font-size:1.5rem}table{border-collapse:collapse}th,td{border:1px solid #888;padding:.5rem;vertical-align:top}th{position:sticky;top:0;background:white}figure{margin:0}img{display:block;width:20rem;max-width:100%;aspect-ratio:${size.width}/${size.height};object-fit:contain;background:#eee}figcaption{padding-top:.25rem}</style>`,
    `</head><body><h1>Illustration model comparison · ${size.width}×${size.height}</h1>`,
    '<table><thead><tr><th scope="col">Illustration style</th>', ...columns, '</tr></thead><tbody>', ...rows, '</tbody></table></body></html>',
    '',
  ].join('\n');
}
