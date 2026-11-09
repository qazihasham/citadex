import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { loadConfig } from '../src/config';
import {
  calculateRetrievalMetrics, cosineSimilarity, cutPassages, embedTexts, labelSpeedPapers, passageMatchesQuote,
  readGoldenSet, type Passage, type PageBlock,
} from '../src/embed-bakeoff';
import { readLock } from '../src/lockfile';
import { buildLlamaServerArgs, waitForLlamaReady } from '../src/llama';
import { run } from '../src/proc';
import { EngineProcess } from '../src/server';

const ROOT = resolve('..');
const GOLDEN_DIR = join(ROOT, 'fixtures', 'golden');
const PARSE_TARGET = 'C:/Citadex/spike-work/embed-bakeoff';
const QUERY_BATCH_SIZE = 16;

interface ModelSpec {
  id: string;
  label: string;
  path: string;
  pooling: 'mean' | 'last';
  queryPrefix: string;
  documentPrefix: string;
}

interface SpeedRow { paper: string; passages: number; seconds: number; passagesPerSecond: number }
interface SpeedTotals { passages: number; seconds: number; passagesPerSecond: number; secondsPerPaper: number }
interface BakeoffPayload {
  date: string;
  server: string;
  cpuOnly: boolean;
  golden: { sourceCount: number; questionCount: number; passageCount: number };
  models: Array<{
    id: string; label: string; modelPath: string; pooling: string; queryPrefix: string; documentPrefix: string;
    embeddingGemmaFormatNote?: string;
    metrics: { recallAt5: number; mrrAt10: number };
    questions: unknown[];
    speed: SpeedRow[];
    speedTotals: SpeedTotals;
  }>;
}

function calculateSpeedTotals(rows: SpeedRow[]): SpeedTotals {
  const passages = rows.reduce((total, row) => total + row.passages, 0);
  const seconds = rows.reduce((total, row) => total + row.seconds, 0);
  return {
    passages,
    seconds,
    passagesPerSecond: seconds === 0 ? 0 : passages / seconds,
    secondsPerPaper: rows.length === 0 ? 0 : seconds / rows.length,
  };
}

function markdownFor(payload: BakeoffPayload, jsonPath: string): string {
  const lines = [
    `# Embedding bake-off Â· ${payload.date}`, '',
    'llama.cpp b12192, CPU only (`-ngl 0`, context 4096). The EmbeddingGemma 2 query and document prefixes use the supplied task format; the downloaded local GGUF metadata sidecar contains hashes only.', '',
    '## Golden-set retrieval', '', '| Model | Pooling | Recall@5 | MRR@10 | Passages |', '| --- | --- | ---: | ---: | ---: |',
    ...payload.models.map((model) => `| ${model.label} | ${model.pooling} | ${model.metrics.recallAt5.toFixed(4)} | ${model.metrics.mrrAt10.toFixed(4)} | ${payload.golden.passageCount} |`),
    '', '## CPU indexing speed', '', '| Model | Source | Passages | Seconds | Passages/second | Seconds/paper |', '| --- | --- | ---: | ---: | ---: | ---: |',
    ...payload.models.flatMap((model) => [
      ...model.speed.map((row) => `| ${model.label} | ${row.paper} | ${row.passages} | ${row.seconds.toFixed(2)} | ${row.passagesPerSecond.toFixed(2)} | — |`),
      `| ${model.label} | Total | ${model.speedTotals.passages} | ${model.speedTotals.seconds.toFixed(2)} | ${model.speedTotals.passagesPerSecond.toFixed(2)} | ${model.speedTotals.secondsPerPaper.toFixed(2)} |`,
    ]),
    '', `Question-level ranks and full measurements: \`${basename(jsonPath)}\`.`, '',
  ];
  return lines.join('\n');
}

function rewriteResults(jsonPath: string): void {
  const payload = JSON.parse(readFileSync(jsonPath, 'utf8')) as BakeoffPayload;
  for (const model of payload.models) {
    model.speed = labelSpeedPapers(model.speed);
    model.speedTotals = calculateSpeedTotals(model.speed);
  }
  writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  writeFileSync(jsonPath.replace(/\.json$/i, '.md'), markdownFor(payload, jsonPath), 'utf8');
}

function modelSpecs(modelsDir: string): ModelSpec[] {
  return [
    {
      id: 'embeddinggemma-2', label: 'EmbeddingGemma 2',
      path: join(modelsDir, 'embed', 'embeddinggemma-2', 'embeddinggemma-2-Q8_0.gguf'),
      pooling: 'mean', queryPrefix: 'task: search result | query: ', documentPrefix: 'title: none | text: ',
    },
    {
      id: 'qwen3-embedding-0.6b', label: 'Qwen3-Embedding-0.6B',
      path: join(modelsDir, 'embed', 'qwen3-embedding-0.6b', 'Qwen3-Embedding-0.6B-Q8_0.gguf'),
      pooling: 'last', queryPrefix: 'Instruct: Given a question, retrieve passages that answer it\nQuery: ', documentPrefix: '',
    },
  ];
}

function findFileRecursively(directory: string, fileName: string): string | undefined {
  if (!existsSync(directory)) return undefined;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isFile() && entry.name === fileName) return path;
    if (entry.isDirectory()) {
      const found = findFileRecursively(path, fileName);
      if (found) return found;
    }
  }
  return undefined;
}

async function ensureParsed(inputDir: string, outputDir: string, pdfNames: string[]): Promise<Map<string, string>> {
  mkdirSync(outputDir, { recursive: true });
  const knownRoots = [outputDir, 'C:/Citadex/spike-work/parse-bench'];
  const findAll = (): Map<string, string> => {
    const found = new Map<string, string>();
    for (const name of pdfNames) {
      for (const root of knownRoots) {
        const path = findFileRecursively(root, `${name}.pdf.json`);
        if (path) { found.set(name, path); break; }
      }
    }
    return found;
  };
  let parsed = findAll();
  if (parsed.size !== pdfNames.length) {
    const env = { ...process.env, HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_PROGRESS_BARS: '1' };
    const result = await run('uv', ['run', 'parse', resolve(inputDir), resolve(outputDir)], {
      cwd: join(ROOT, 'spikes', 'parse'), timeoutMs: 3_600_000, env,
    });
    if (result.timedOut || result.code !== 0) {
      throw new Error(`Docling parse failed: ${(result.stderr || result.stdout).slice(-2000)}`);
    }
    parsed = findAll();
  }
  const missing = pdfNames.filter((name) => !parsed.has(name));
  if (missing.length) throw new Error(`parse JSON not found for: ${missing.join(', ')}`);
  return parsed;
}

function pageBlocks(jsonPath: string): PageBlock[] {
  const parsed: unknown = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const blocks = typeof parsed === 'object' && parsed !== null ? (parsed as { blocks?: unknown }).blocks : undefined;
  if (!Array.isArray(blocks)) throw new Error(`parse JSON has no blocks array: ${jsonPath}`);
  const pages: PageBlock[] = [];
  for (const raw of blocks) {
    if (typeof raw !== 'object' || raw === null) continue;
    const block = raw as { text?: unknown; location?: { number?: unknown; numbers?: unknown } };
    if (typeof block.text !== 'string' || !block.text.trim()) continue;
    const rawPages = Array.isArray(block.location?.numbers) ? block.location.numbers : [block.location?.number];
    for (const page of rawPages) if (typeof page === 'number' && Number.isInteger(page)) pages.push({ text: block.text, page });
  }
  return pages;
}

async function freePort(): Promise<number> {
  const { createServer } = await import('node:net');
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolveListen);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('could not reserve a local port');
  const port = address.port;
  await new Promise<void>((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return port;
}

async function withEmbeddingServer<T>(model: ModelSpec, action: (baseUrl: string) => Promise<T>): Promise<T> {
  const config = loadConfig();
  const lock = readLock();
  const engine = lock.engines['llama.cpp'];
  if (!engine) throw new Error('llama.cpp is missing from runtimes.lock.json; run npm run engines:install');
  const executable = join(config.runtimesDir, engine.exe);
  if (!existsSync(executable)) throw new Error(`llama-server not found: ${executable}`);
  if (!existsSync(model.path)) throw new Error(`embedding model not found: ${model.path}`);
  const port = await freePort();
  const args = buildLlamaServerArgs({
    modelPath: model.path, port, contextSize: 4096, batchSize: 4096, gpuLayers: 0,
    extraArgs: ['--embedding', '--pooling', model.pooling],
  });
  const env = { ...process.env };
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathKey] = [
    ...engine.dllDirs.map((dir) => join(config.runtimesDir, dir)), dirname(executable), env[pathKey],
  ].filter(Boolean).join(';');
  const server = new EngineProcess();
  const started = server.start(executable, args, { cwd: dirname(executable), env });
  if (!started.ok) throw new Error(started.error);
  try {
    const baseUrl = `http://127.0.0.1:${port}`;
    await waitForLlamaReady(`${baseUrl}/health`, 300_000);
    return await action(baseUrl);
  } finally {
    if (server.pid !== null) {
      const stopped = await server.stop();
      if (!stopped.ok) throw new Error(`could not stop llama-server: ${stopped.error}`);
    }
  }
}

async function embedBatches(baseUrl: string, texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += QUERY_BATCH_SIZE) {
    vectors.push(...await embedTexts(baseUrl, texts.slice(i, i + QUERY_BATCH_SIZE)));
  }
  return vectors;
}

function cosineRank(query: number[], vectors: number[][], passages: Passage[]): string[] {
  return passages.map((passage, index) => ({ id: passage.id, score: cosineSimilarity(query, vectors[index]!) }))
    .sort((a, b) => b.score - a.score).map(({ id }) => id);
}

function dateString(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

async function runBakeoff(speedDir?: string): Promise<void> {
  const config = loadConfig();
  const names = ['bioengineering-13-00120', 'fbioe-13-1659002', 'sensors-24-05045'];
  const goldenParse = await ensureParsed(GOLDEN_DIR, `${PARSE_TARGET}/golden`, names);
  const passageList: Passage[] = [];
  const questions: Array<{ id: string; question: string; answerClaims: string[] }> = [];
  const claims = new Map<string, { quote: string }>();
  for (const name of names) {
    const golden = readGoldenSet(join(GOLDEN_DIR, `${name}.claims.json`));
    const sourcePassages = cutPassages(pageBlocks(goldenParse.get(name)!), golden.source);
    passageList.push(...sourcePassages);
    for (const claim of golden.claims) claims.set(`${name}:${claim.id}`, { quote: claim.quote });
    questions.push(...golden.questions.map((question) => ({
      id: `${name}:${question.id}`, question: question.question,
      answerClaims: question.answer_claims.map((id) => `${name}:${id}`),
    })));
  }
  if (questions.length !== 24) throw new Error(`expected 24 golden questions; found ${questions.length}`);

  let privatePapers: Array<{ name: string; passages: Passage[] }> = [];
  if (speedDir) {
    const privateRoot = resolve(ROOT, speedDir);
    if (!existsSync(privateRoot)) throw new Error(`speed corpus directory not found: ${privateRoot}`);
    const pdfNames = readdirSync(privateRoot).filter((name) => name.toLowerCase().endsWith('.pdf')).map((name) => name.slice(0, -4)).sort();
    const privateParse = await ensureParsed(privateRoot, `${PARSE_TARGET}/private`, pdfNames);
    privatePapers = pdfNames.map((name) => ({ name: `${name}.pdf`, passages: cutPassages(pageBlocks(privateParse.get(name)!), `${name}.pdf`) }));
  }

  const results = [];
  for (const model of modelSpecs(config.modelsDir)) {
    console.log(`Embedding with ${model.label} on CPU...`);
    const result = await withEmbeddingServer(model, async (baseUrl) => {
      const documentVectors = await embedBatches(baseUrl, passageList.map((passage) => model.documentPrefix + passage.text));
      const queryVectors = await embedBatches(baseUrl, questions.map((question) => model.queryPrefix + question.question));
      const evaluated = questions.map((question, questionIndex) => {
        const answerPassageIds = new Set<string>();
        for (const claimId of question.answerClaims) {
          const quote = claims.get(claimId)?.quote;
          if (!quote) throw new Error(`golden question references unknown claim ${claimId}`);
          passageList.forEach((passage, index) => {
            if (passageMatchesQuote(passageList, index, quote)) {
              answerPassageIds.add(passage.id);
              const next = passageList[index + 1];
              if (next?.source === passage.source && next.page === passage.page) answerPassageIds.add(next.id);
            }
          });
        }
        const rankedPassageIds = cosineRank(queryVectors[questionIndex]!, documentVectors, passageList);
        return { questionId: question.id, rankedPassageIds, answerPassageIds: [...answerPassageIds] };
      });
      const metrics = calculateRetrievalMetrics(evaluated);
      const speed = [];
      for (const paper of privatePapers) {
        const startedAt = performance.now();
        await embedBatches(baseUrl, paper.passages.map((passage) => model.documentPrefix + passage.text));
        const seconds = (performance.now() - startedAt) / 1000;
        speed.push({ paper: paper.name, passages: paper.passages.length, seconds, passagesPerSecond: paper.passages.length / seconds });
      }
      return { metrics, questions: evaluated.map(({ questionId, rankedPassageIds, answerPassageIds }) => ({
        questionId, firstRelevantRank: rankedPassageIds.findIndex((id) => answerPassageIds.includes(id)) + 1 || null,
      })), speed };
    });
    results.push({
      id: model.id, label: model.label, modelPath: model.path, pooling: model.pooling,
      queryPrefix: model.queryPrefix, documentPrefix: model.documentPrefix,
      embeddingGemmaFormatNote: model.id === 'embeddinggemma-2'
        ? 'Used the supplied EmbeddingGemma task format (query: task: search result | query: ; document: title: none | text: ). The local GGUF metadata sidecar is a download hash record, not model metadata; no alternate v2 format was exposed there.'
        : undefined,
      ...result,
      speed: labelSpeedPapers(result.speed),
      speedTotals: calculateSpeedTotals(result.speed),
    });
  }

  const resultDir = join(ROOT, 'spikes', 'results');
  mkdirSync(resultDir, { recursive: true });
  const outputDate = dateString();
  const jsonPath = join(resultDir, `embed-bakeoff-${outputDate}.json`);
  const markdownPath = join(resultDir, `embed-bakeoff-${outputDate}.md`);
  const payload = { date: outputDate, server: 'llama.cpp b12192', cpuOnly: true, golden: { sourceCount: 3, questionCount: questions.length, passageCount: passageList.length }, models: results } as BakeoffPayload;
  writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  writeFileSync(markdownPath, markdownFor(payload, jsonPath), 'utf8');
  console.log(JSON.stringify({ json: jsonPath, markdown: markdownPath, goldenPassages: passageList.length, questions: questions.length, privatePapers: privatePapers.length }, null, 2));
}

function parseArgs(args: string[]): { speedDir?: string; rewritePath?: string } {
  if (args.length === 0) return {};
  if (args.length === 2 && args[0] === '--speed') return { speedDir: args[1] };
  if (args.length === 2 && args[0] === '--rewrite-results') return { rewritePath: args[1] };
  throw new Error('usage: npm run embed:bakeoff [-- --speed <pdf-directory> | --rewrite-results <json-path>]');
}

const options = parseArgs(process.argv.slice(2));
if (options.rewritePath) {
  rewriteResults(resolve(options.rewritePath));
} else runBakeoff(options.speedDir).catch((error) => {
  console.error(`embed:bakeoff failed: ${(error as Error).message}`);
  process.exitCode = 1;
});
