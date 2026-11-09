import { readFileSync } from 'node:fs';

export interface PageBlock { text: string; page: number }
export interface Passage { id: string; source: string; page: number; text: string }
export interface RetrievalQuestion { questionId: string; rankedPassageIds: string[]; answerPassageIds: string[] }
export interface RetrievalMetrics { questionCount: number; recallAt5: number; mrrAt10: number }

export function labelSpeedPapers<T extends { paper: string }>(papers: T[]): Array<Omit<T, 'paper'> & { paper: string }> {
  return [...papers]
    .sort((left, right) => left.paper < right.paper ? -1 : left.paper > right.paper ? 1 : 0)
    .map(({ paper: _paper, ...row }, index) => ({ ...row, paper: `paper-${String(index + 1).padStart(2, '0')}` }));
}

export function cutPassages(blocks: PageBlock[], source = 'source'): Passage[] {
  const pages: PageBlock[] = [];
  for (const block of blocks) {
    const previous = pages.at(-1);
    if (previous?.page === block.page) previous.text += ` ${block.text}`;
    else pages.push({ ...block });
  }
  const passages: Passage[] = [];
  for (const { page, text } of pages) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const passageCount = Math.ceil(words.length / 250);
    const passageSize = Math.ceil(words.length / passageCount);
    for (let start = 0; start < words.length; start += passageSize) {
      passages.push({ id: `${source}:p${page}:${passages.length}`, source, page, text: words.slice(start, start + passageSize).join(' ') });
    }
  }
  return passages;
}

export function normalizeQuote(text: string): string {
  return text
    .replace(/-?\s*\uFFFE\s*/g, '')
    .replace(/\uFFFE/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase();
}

export function passageMatchesQuote(passages: Passage[], index: number, quote: string): boolean {
  const target = normalizeQuote(quote);
  if (normalizeQuote(passages[index]!.text).includes(target)) return true;
  const current = passages[index]!;
  const next = passages[index + 1];
  if (!next || next.source !== current.source || next.page !== current.page) return false;
  return normalizeQuote(`${current.text} ${next.text}`).includes(target);
}

export function calculateRetrievalMetrics(questions: RetrievalQuestion[]): RetrievalMetrics {
  if (questions.length === 0) throw new Error('cannot calculate retrieval metrics without questions');
  let hitsAt5 = 0;
  let reciprocalRanks = 0;
  for (const question of questions) {
    const answers = new Set(question.answerPassageIds);
    const rank = question.rankedPassageIds.findIndex((id, index) => index < 10 && answers.has(id));
    if (question.rankedPassageIds.slice(0, 5).some((id) => answers.has(id))) hitsAt5 += 1;
    if (rank !== -1) reciprocalRanks += 1 / (rank + 1);
  }
  return { questionCount: questions.length, recallAt5: hitsAt5 / questions.length, mrrAt10: reciprocalRanks / questions.length };
}

export async function embedTexts(baseUrl: string, texts: string[], timeoutMs = 300_000): Promise<number[][]> {
  const response = await fetch(`${baseUrl}/v1/embeddings`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ input: texts }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`embedding request failed with HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const body: unknown = await response.json();
  if (typeof body !== 'object' || body === null || !Array.isArray((body as { data?: unknown }).data)) {
    throw new Error('embedding response has no data array');
  }
  const data = (body as { data: Array<{ index?: unknown; embedding?: unknown }> }).data;
  const ordered = [...data].sort((a, b) => Number(a.index ?? 0) - Number(b.index ?? 0));
  const vectors = ordered.map((item) => item.embedding);
  if (vectors.length !== texts.length || vectors.some((vector) => !Array.isArray(vector) || vector.some((value) => typeof value !== 'number' || !Number.isFinite(value)))) {
    throw new Error(`embedding response returned ${vectors.length} valid vectors for ${texts.length} inputs`);
  }
  return vectors as number[][];
}

export interface GoldenSet {
  source: string;
  claims: Array<{ id: string; quote: string; page: number }>;
  questions: Array<{ id: string; question: string; answer_claims: string[] }>;
}

export function readGoldenSet(path: string): GoldenSet {
  return JSON.parse(readFileSync(path, 'utf8')) as GoldenSet;
}

export function cosineSimilarity(left: number[], right: number[]): number {
  if (left.length !== right.length || left.length === 0) throw new Error('embedding dimensions do not match');
  let dot = 0; let leftNorm = 0; let rightNorm = 0;
  for (let i = 0; i < left.length; i += 1) {
    dot += left[i]! * right[i]!;
    leftNorm += left[i]! ** 2;
    rightNorm += right[i]! ** 2;
  }
  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}
