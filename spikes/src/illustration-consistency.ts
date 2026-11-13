import type { IllustrationPrompts, IllustrationStyle, IllustrationSubject } from './illustrations';
import type { IllustrationSize } from './illustrations';

export interface ConsistencyPrompts extends IllustrationPrompts {
  styles: Array<IllustrationStyle & { sheet?: string }>;
  finalStyles: string[];
}

export interface IllustrationConsistencyJob {
  subject: IllustrationSubject;
  style: IllustrationStyle & { sheet: string };
  seed: number;
  method: 'sheet' | 'reference';
}

export interface IllustrationConsistencyItem {
  styleId: string;
  styleName: string;
  subjectId: string;
  subjectName: string;
  method: 'A' | 'B' | 'C';
  imagePath: string;
  seconds: number | null;
}

export function buildConsistencyPrompt(subject: string, sheet: string, suffix: string): string {
  return [subject, sheet, suffix].map((part) => part.trim()).filter(Boolean).join(', ');
}

export function planIllustrationConsistencyJobs(prompts: ConsistencyPrompts): IllustrationConsistencyJob[] {
  return prompts.finalStyles.flatMap((styleId, styleIndex) => {
    const style = prompts.styles.find((candidate) => candidate.id === styleId);
    if (!style) throw new Error(`unknown final Illustration style: ${styleId}`);
    if (!style.sheet?.trim()) throw new Error(`final Illustration style ${styleId} has no sheet`);
    return (['sheet', 'reference'] as const).flatMap((method) => prompts.subjects.map((subject) => ({
      subject, style: { ...style, sheet: style.sheet! }, seed: prompts.seedBase + styleIndex, method,
    })));
  });
}

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

export function buildConsistencyPage(items: readonly IllustrationConsistencyItem[], size: IllustrationSize): string {
  const styles = [...new Map(items.map((item) => [item.styleId, item.styleName])).entries()];
  const subjects = [...new Map(items.map((item) => [item.subjectId, item.subjectName])).entries()];
  const methods = ['A', 'B', 'C'] as const;
  const headers = methods.map((method) => `<th scope="colgroup" colspan="${subjects.length}">${method}</th>`).join('');
  const subjectHeaders = methods.flatMap(() => subjects.map(([, name]) => `<th scope="col">${escapeHtml(name)}</th>`)).join('');
  const rows = styles.map(([styleId, styleName]) => {
    const cells = methods.flatMap((method) => subjects.map(([subjectId]) => {
      const item = items.find((candidate) => candidate.styleId === styleId && candidate.subjectId === subjectId && candidate.method === method);
      if (!item) return '<td>Image unavailable</td>';
      const time = item.seconds === null ? 'time unavailable' : `${item.seconds.toFixed(1)} s`;
      return `<td><figure><img loading="lazy" src="${escapeHtml(item.imagePath)}" alt="${escapeHtml(item.subjectName)} in ${escapeHtml(styleName)} style, method ${method}"><figcaption>${time}</figcaption></figure></td>`;
    }));
    return `<tr><th scope="row">${escapeHtml(styleName)}</th>${cells.join('')}</tr>`;
  });
  return [
    '<!doctype html>', '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Illustration style consistency</title>',
    `<style>body{font-family:system-ui,sans-serif;margin:1rem}h1{font-size:1.5rem}table{border-collapse:collapse}th,td{border:1px solid #888;padding:.5rem;vertical-align:top}th{position:sticky;top:0;background:white}figure{margin:0}img{display:block;width:20rem;max-width:100%;aspect-ratio:${size.width}/${size.height};object-fit:contain;background:#eee}figcaption{padding-top:.25rem}</style>`,
    `</head><body><h1>Illustration style consistency · ${size.width}×${size.height}</h1>`,
    '<table><thead><tr><th scope="col" rowspan="2">Illustration style</th>', headers, '</tr><tr>', subjectHeaders, '</tr></thead><tbody>', ...rows, '</tbody></table></body></html>', '',
  ].join('\n');
}
