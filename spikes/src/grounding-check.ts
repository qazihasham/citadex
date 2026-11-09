import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EngineProcess } from './server';
import { buildLlamaServerArgs, waitForLlamaReady } from './llama';
import { loadConfig } from './config';
import { readLock } from './lockfile';
import { cutPassages, type Passage } from './embed-bakeoff';

export type Verdict = 'supported' | 'partly' | 'unsupported';
export interface ChatRequest {
  messages: Array<{ role: 'user'; content: string }>;
  response_format: { type: 'json_schema'; json_schema: { name: string; strict: true; schema: Record<string, unknown> } };
}
export interface GroundingUnit { claim: string; quotes: string[] }
export interface WriterUnit { text: string; passage_id: string; quote: string }
export interface WriterPassage { id: string; text: string }

const VERDICT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['verdict', 'reason'],
  properties: { verdict: { type: 'string', enum: ['supported', 'partly', 'unsupported'] }, reason: { type: 'string' } },
};
const WRITER_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['units'],
  properties: { units: { type: 'array', items: { type: 'object', additionalProperties: false,
    required: ['text', 'passage_id', 'quote'], properties: {
      text: { type: 'string' }, passage_id: { type: 'string' }, quote: { type: 'string' },
    } } } },
};

export function buildVerifierRequest(unit: GroundingUnit): ChatRequest {
  return {
    messages: [{ role: 'user', content: `Decide whether the factual unit is supported by its quoted evidence. Use only the unit and quotes; do not use outside knowledge. Return supported only when all factual content is entailed, partly when some but not all is supported, and unsupported when the evidence does not support it. Give a brief reason.\n\nUnit:\n${unit.claim}\n\nQuotes:\n${unit.quotes.map((quote, index) => `[${index + 1}] ${quote}`).join('\n')}` }],
    response_format: { type: 'json_schema', json_schema: { name: 'grounding_verdict', strict: true, schema: VERDICT_SCHEMA } },
  };
}

export function buildWriterRequest(input: { question: string; passages: WriterPassage[] }): ChatRequest {
  return {
    messages: [{ role: 'user', content: `Answer the question using only these passages. Return concise factual units. Every unit must cite one passage id and an exact, contiguous quote copied from that passage. Do not add facts unsupported by the quote. If the passages do not answer the question, return no units.\n\nQuestion:\n${input.question}\n\nPassages:\n${input.passages.map((passage) => `[${passage.id}] ${passage.text}`).join('\n\n')}` }],
    response_format: { type: 'json_schema', json_schema: { name: 'cited_answer', strict: true, schema: WRITER_SCHEMA } },
  };
}

export function normalizeGroundingQuote(text: string): string {
  return text.replace(/-?\s*\uFFFE\s*/g, '').replace(/\uFFFE/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase();
}

export interface GroundingScoreInput { kind: 'true' | 'seeded'; category?: string; verdict: Verdict }
export function calculateGroundingScores(rows: GroundingScoreInput[]): {
  trueClaimFalseFlagShare: number; seededErrorsCaughtShare: number; seededErrorsByCategory: Record<string, number>;
} {
  const truth = rows.filter((row) => row.kind === 'true');
  const seeded = rows.filter((row) => row.kind === 'seeded');
  const categories = [...new Set(seeded.map((row) => row.category ?? 'uncategorized'))];
  const share = (items: GroundingScoreInput[], matches: (row: GroundingScoreInput) => boolean): number =>
    items.length ? items.filter(matches).length / items.length : 0;
  return {
    trueClaimFalseFlagShare: share(truth, (row) => row.verdict !== 'supported'),
    seededErrorsCaughtShare: share(seeded, (row) => row.verdict === 'unsupported'),
    seededErrorsByCategory: Object.fromEntries(categories.map((category) => [category,
      share(seeded.filter((row) => (row.category ?? 'uncategorized') === category), (row) => row.verdict === 'unsupported')])),
  };
}

export function scoreWriterQuotes(units: WriterUnit[], passages: WriterPassage[]): {
  citedQuoteCount: number; matchedQuoteCount: number; quoteValidity: number; details: Array<{ passageId: string; matched: boolean }>;
} {
  const byId = new Map(passages.map((passage) => [passage.id, passage.text]));
  const details = units.map((unit) => {
    const text = byId.get(unit.passage_id);
    return { passageId: unit.passage_id, matched: text !== undefined && normalizeGroundingQuote(text).includes(normalizeGroundingQuote(unit.quote)) };
  });
  const matchedQuoteCount = details.filter((detail) => detail.matched).length;
  return { citedQuoteCount: units.length, matchedQuoteCount, quoteValidity: units.length ? matchedQuoteCount / units.length : 0, details };
}

class InvalidChatResponseError extends Error {}

export async function requestChatJson<T>(baseUrl: string, request: ChatRequest, model: 'gemma' | 'qwen', maxTokens: number, fetcher: typeof fetch = fetch): Promise<T> {
  const response = await fetcher(`${baseUrl}/v1/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...request, temperature: 0, max_tokens: maxTokens, stream: false,
      ...(model === 'qwen' ? { chat_template_kwargs: { enable_thinking: false } } : {}) }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!response.ok) throw new Error(`chat request failed with HTTP ${response.status}: ${(await response.text()).slice(0, 500)}`);
  const body: unknown = await response.json();
  const choice = (body as { choices?: Array<{ message?: { content?: unknown }; finish_reason?: unknown }> }).choices?.[0];
  if (choice?.finish_reason === 'length') throw new InvalidChatResponseError('chat response finish_reason was length');
  const content = choice?.message?.content;
  if (typeof content !== 'string') throw new Error('chat response has no text content');
  try { return JSON.parse(content) as T; } catch (error) { throw new InvalidChatResponseError(`chat response is not valid JSON: ${(error as Error).message}`); }
}

interface Claim { id: string; claim: string; quote: string; page: number }
interface Question { id: string; question: string; answer_claims: string[]; pages: number[] }
interface Golden { source: string; claims: Claim[]; questions: Question[] }
interface SeedError { id: string; category: string; source_claim_id: string; unit: string; quote: string; source: string; }
const GOLDEN_DIR = fileURLToPath(new URL('../../fixtures/golden/', import.meta.url));

function readGolden(): Golden[] {
  return ['bioengineering-13-00120.claims.json', 'fbioe-13-1659002.claims.json', 'sensors-24-05045.claims.json']
    .map((name) => JSON.parse(readFileSync(join(GOLDEN_DIR, name), 'utf8')) as Golden);
}

export function parseModelOption(args: string[]): 'gemma' | 'qwen' | 'all' {
  const index = args.indexOf('--model');
  const value = index < 0 ? 'all' : args[index + 1];
  if (value !== 'gemma' && value !== 'qwen' && value !== 'all') throw new Error('usage: npm run grounding:check -- --model gemma|qwen|all');
  return value;
}

function readPassages(source: string): Passage[] {
  const config = loadConfig();
  const roots = [join(config.workDir, 'embed-bakeoff', 'golden'), join(config.workDir, 'parse-bench')];
  let lastError = '';
  for (const root of roots) {
    const candidates = [join(root, source, 'without_formulas', `${source}.json`), join(root, source, 'with_formulas', `${source}.json`), join(root, `${source}.json`)];
    const path = candidates.find(existsSync);
    if (!path) { lastError = `no parse JSON for ${source} under ${root}`; continue; }
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as { blocks?: Array<{ text?: unknown; location?: { number?: unknown } }> };
    const blocks = (parsed.blocks ?? []).filter((block) => typeof block.text === 'string' && typeof block.location?.number === 'number')
      .map((block) => ({ text: block.text as string, page: block.location!.number as number }));
    return cutPassages(blocks, source);
  }
  throw new Error(`${lastError}. Run the offline Docling parse into C:/Citadex/spike-work/parse-bench or embed-bakeoff/golden.`);
}

function chooseWriterPassages(passages: Passage[], pages: number[]): Passage[] {
  const requested = new Set(pages);
  const distractors = [...new Set(passages.map((passage) => passage.page).filter((page) => !requested.has(page)))].slice(0, 2);
  const selected = new Set([...requested, ...distractors]);
  return passages.filter((passage) => selected.has(passage.page));
}

export async function requestVerifierResult(baseUrl: string, request: ChatRequest, model: 'gemma' | 'qwen'): Promise<{ verdict: Verdict; reason: string; invalidResponse?: true }> {
  let result: { verdict: Verdict; reason: string };
  try { result = await requestChatJson<{ verdict: Verdict; reason: string }>(baseUrl, request, model, 512); }
  catch (error) {
    if (error instanceof InvalidChatResponseError) return { verdict: 'unsupported', reason: error.message, invalidResponse: true };
    throw error;
  }
  if (!['supported', 'partly', 'unsupported'].includes(result.verdict) || typeof result.reason !== 'string') throw new Error('verifier returned an invalid verdict object');
  return result;
}

export async function requestWriterResult(baseUrl: string, request: ChatRequest, model: 'gemma' | 'qwen', passages: WriterPassage[]): Promise<ReturnType<typeof scoreWriterQuotes> & { reason?: string; invalidResponse?: true }> {
  try {
    const result = await requestChatJson<{ units: WriterUnit[] }>(baseUrl, request, model, 3072);
    return scoreWriterQuotes(result.units, passages);
  } catch (error) {
    if (error instanceof InvalidChatResponseError) return { ...scoreWriterQuotes([], passages), reason: error.message, invalidResponse: true };
    throw error;
  }
}

async function runModel(model: 'gemma' | 'qwen', seededErrors: SeedError[]): Promise<Record<string, unknown>> {
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['llama.cpp'];
  if (!engine) throw new Error('llama.cpp is missing from runtimes.lock.json; run npm run engines:install');
  const executable = join(config.runtimesDir, engine.exe);
  if (!existsSync(executable)) throw new Error(`required file not found: ${executable}`);
  const modelPaths = {
    gemma: join(config.modelsDir, 'llm', 'gemma-4-12b', 'gemma-4-12b-it-qat-q4_0.gguf'),
    qwen: join(config.modelsDir, 'llm', 'qwen3.5-9b', 'Qwen3.5-9B-Q5_K_M.gguf'),
  };
  if (!existsSync(modelPaths[model])) throw new Error(`required model not found: ${modelPaths[model]}`);
  const port = model === 'gemma' ? 8091 : 8092;
  const server = new EngineProcess();
  const started = server.start(executable, buildLlamaServerArgs({ modelPath: modelPaths[model], port, contextSize: 8192, extraArgs: ['--reasoning', 'off'] }), {
    cwd: join(config.runtimesDir, engine.installDir), env: { ...process.env, PATH: engine.dllDirs.map((dir) => join(config.runtimesDir, dir)).join(';') + `;${process.env.PATH ?? ''}` },
  });
  if (!started.ok) throw new Error(started.error);
  const baseUrl = `http://127.0.0.1:${port}`;
  const startedAt = performance.now();
  try {
    await waitForLlamaReady(`${baseUrl}/health`);
    const golden = readGolden();
    const passagesBySource = new Map(golden.map(({ source }) => [source, readPassages(source)]));
    const trueRows: Array<GroundingScoreInput & { id: string; reason: string; seconds: number; invalidResponse?: true }> = [];
    for (const paper of golden) for (const claim of paper.claims) {
      const before = performance.now();
      const result = await requestVerifierResult(baseUrl, buildVerifierRequest({ claim: claim.claim, quotes: [claim.quote] }), model);
      trueRows.push({ kind: 'true', verdict: result.verdict, id: claim.id, reason: result.reason, ...(result.invalidResponse ? { invalidResponse: true } : {}), seconds: (performance.now() - before) / 1000 });
    }
    const seededRows: Array<GroundingScoreInput & { id: string; reason: string; seconds: number; invalidResponse?: true }> = [];
    for (const unit of seededErrors) {
      const before = performance.now();
      const result = await requestVerifierResult(baseUrl, buildVerifierRequest({ claim: unit.unit, quotes: [unit.quote] }), model);
      seededRows.push({ kind: 'seeded', category: unit.category, verdict: result.verdict, id: unit.id, reason: result.reason, ...(result.invalidResponse ? { invalidResponse: true } : {}), seconds: (performance.now() - before) / 1000 });
    }
    const writerRows: Array<Record<string, unknown>> = [];
    for (const paper of golden) for (const question of paper.questions) {
      const passages = chooseWriterPassages(passagesBySource.get(paper.source)!, question.pages);
      const result = await requestWriterResult(baseUrl, buildWriterRequest({ question: question.question, passages }), model, passages);
      writerRows.push({ questionId: question.id, ...result });
    }
    const citedQuoteCount = writerRows.reduce((sum, row) => sum + Number(row.citedQuoteCount), 0);
    const matchedQuoteCount = writerRows.reduce((sum, row) => sum + Number(row.matchedQuoteCount), 0);
    const invalidVerifierResponses = [...trueRows, ...seededRows].filter((row) => row.invalidResponse).length;
    const invalidWriterResponses = writerRows.filter((row) => row.invalidResponse).length;
    return { model, invalidResponses: { verifier: invalidVerifierResponses, writer: invalidWriterResponses, total: invalidVerifierResponses + invalidWriterResponses }, verifier: { ...calculateGroundingScores([...trueRows, ...seededRows]), meanSecondsPerCheck: [...trueRows, ...seededRows].reduce((sum, row) => sum + row.seconds, 0) / (trueRows.length + seededRows.length), trueClaims: trueRows, seededErrors: seededRows }, writer: { questions: writerRows, citedQuoteCount, matchedQuoteCount, quoteValidity: citedQuoteCount ? matchedQuoteCount / citedQuoteCount : 0 }, elapsedSeconds: (performance.now() - startedAt) / 1000 };
  } finally {
    const stopped = await server.stop();
    if (!stopped.ok) throw new Error(`could not stop llama-server: ${stopped.error}`);
  }
}

function markdown(results: Array<Record<string, unknown>>, date: string): string {
  const lines = [`# Grounding check · ${date}`, '', 'GPU model runs were executed by the reviewer; this report contains the measurements recorded for this run.', '', '| Model | True claims wrongly flagged | Seeded errors caught | Mean seconds per check | Writer quote validity | Invalid responses |', '| --- | ---: | ---: | ---: | ---: | ---: |'];
  for (const item of results) {
    const verifier = item.verifier as Record<string, unknown>; const writer = item.writer as Record<string, unknown>;
    const total = Number(writer.citedQuoteCount); const matched = Number(writer.matchedQuoteCount);
    const invalid = item.invalidResponses as { verifier: number; writer: number; total: number };
    lines.push(`| ${item.model} | ${Number(verifier.trueClaimFalseFlagShare).toFixed(3)} | ${Number(verifier.seededErrorsCaughtShare).toFixed(3)} | ${Number(verifier.meanSecondsPerCheck).toFixed(2)} | ${total ? (matched / total).toFixed(3) : 'n/a'} | ${invalid.total} (verifier ${invalid.verifier}, writer ${invalid.writer}) |`);
    lines.push('', `Category catches: \`${JSON.stringify(verifier.seededErrorsByCategory)}\``, '');
  }
  return `${lines.join('\n')}\n`;
}

export async function runGroundingCheck(models: Array<'gemma' | 'qwen'>, options: { seededPath?: string; resultsDir?: string; now?: Date } = {}): Promise<{ jsonPath: string; markdownPath: string }> {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const seededPath = options.seededPath ?? join(root, 'fixtures', 'golden', 'seeded-errors.json');
  const seededErrors = JSON.parse(readFileSync(seededPath, 'utf8').replace(/^\uFEFF/, '')) as SeedError[];
  const results: Array<Record<string, unknown>> = [];
  for (const model of models) results.push(await runModel(model, seededErrors));
  const date = (options.now ?? new Date()).toISOString().slice(0, 10);
  const resultsDir = options.resultsDir ?? fileURLToPath(new URL('../results/', import.meta.url));
  const { mkdirSync, writeFileSync } = await import('node:fs');
  mkdirSync(resultsDir, { recursive: true });
  const base = join(resultsDir, `grounding-check-${date}`);
  const payload = { date, runs: results };
  writeFileSync(`${base}.json`, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  writeFileSync(`${base}.md`, markdown(results, date), 'utf8');
  return { jsonPath: `${base}.json`, markdownPath: `${base}.md` };
}
