import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  buildVerifierRequest,
  buildWriterRequest,
  calculateGroundingScores,
  normalizeGroundingQuote,
  requestChatJson,
  requestVerifierResult,
  requestWriterResult,
  scoreWriterQuotes,
} from '../src/grounding-check';

describe('grounding prompts and scores', () => {
  it('asks the verifier for a three-way judgment from only the unit and quotes', () => {
    const request = buildVerifierRequest({ claim: 'The trial enrolled 20 people.', quotes: ['We enrolled 10 people.'] });
    expect(request.messages[0]?.content).toContain('The trial enrolled 20 people.');
    expect(request.messages[0]?.content).toContain('We enrolled 10 people.');
    const schema = request.response_format.json_schema.schema as { properties: { verdict: { enum: string[] } } };
    expect(schema.properties.verdict.enum).toEqual(['supported', 'partly', 'unsupported']);
  });

  it('counts partly as a false flag and reports the error share by category', () => {
    expect(calculateGroundingScores([
      { kind: 'true', verdict: 'supported' },
      { kind: 'true', verdict: 'partly' },
      { kind: 'seeded', category: 'negation flipped', verdict: 'unsupported' },
      { kind: 'seeded', category: 'negation flipped', verdict: 'partly' },
    ])).toEqual({ trueClaimFalseFlagShare: 0.5, seededErrorsCaughtShare: 0.5, seededErrorsByCategory: { 'negation flipped': 0.5 } });
  });

  it('normalizes pdfium line-break hyphens and whitespace when matching writer quotes', () => {
    expect(normalizeGroundingQuote('inter\uFFFE national   data')).toBe('international data');
    expect(scoreWriterQuotes([{ text: 'the international data was used', passage_id: 'p1', quote: 'international data' }], [
      { id: 'p1', text: 'We used inter\uFFFE national data.' },
    ])).toEqual({ citedQuoteCount: 1, matchedQuoteCount: 1, quoteValidity: 1, details: [{ passageId: 'p1', matched: true }] });
  });

  it('builds a writer request with provided pages and distractors and exact-quote output schema', () => {
    const request = buildWriterRequest({ question: 'What was measured?', passages: [{ id: 'p1', text: 'Heart rate was measured.' }] });
    expect(request.messages[0]?.content).toContain('p1');
    const schema = request.response_format.json_schema.schema as { properties: { units: { items: { required: string[] } } } };
    expect(schema.properties.units.items.required).toEqual(['text', 'passage_id', 'quote']);
  });
});

describe('requestChatJson', () => {
  it('sends deterministic schema-constrained JSON chat requests and parses the answer', async () => {
    const seen: Array<{ url: string | undefined; body: Record<string, unknown> }> = [];
    const server = createServer(async (request, response) => {
      let body = '';
      for await (const part of request) body += part;
      seen.push({ url: request.url, body: JSON.parse(body) as Record<string, unknown> });
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ choices: [{ message: { content: '{"verdict":"supported","reason":"quoted"}' } }] }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('test server did not bind');
    try {
      await expect(requestChatJson(`http://127.0.0.1:${address.port}`, buildVerifierRequest({ claim: 'a fact', quotes: ['a quote'] }), 'qwen', 512))
        .resolves.toEqual({ verdict: 'supported', reason: 'quoted' });
      expect(seen[0]?.url).toBe('/v1/chat/completions');
      expect(seen[0]?.body.temperature).toBe(0);
      expect(seen[0]?.body.max_tokens).toBe(512);
      expect(seen[0]?.body.chat_template_kwargs).toEqual({ enable_thinking: false });
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});

describe('truncated grounding responses', () => {
  async function withFakeServer(handler: (body: Record<string, unknown>) => unknown, run: (baseUrl: string) => Promise<void>) {
    const server = createServer(async (request, response) => {
      let body = '';
      for await (const part of request) body += part;
      const result = handler(JSON.parse(body) as Record<string, unknown>);
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(result));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('test server did not bind');
    try { await run(`http://127.0.0.1:${address.port}`); }
    finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
  }

  it('records a truncated verifier response as unsupported and uses 512 tokens', async () => {
    await withFakeServer((body) => {
      expect(body.max_tokens).toBe(512);
      expect(body.response_format).toBeDefined();
      return { choices: [{ message: { content: '{"verdict":"unsupported","reason":"cut' }, finish_reason: 'length' }] };
    }, async (baseUrl) => {
      const result = await requestVerifierResult(baseUrl, buildVerifierRequest({ claim: 'fact', quotes: ['quote'] }), 'gemma');
      expect(result).toEqual({ verdict: 'unsupported', reason: expect.stringContaining('finish_reason'), invalidResponse: true });
    });
  });

  it('records a truncated writer response as zero valid quotes and uses 3072 tokens', async () => {
    await withFakeServer((body) => {
      expect(body.max_tokens).toBe(3072);
      expect(body.response_format).toBeDefined();
      return { choices: [{ message: { content: '{"units":[{"text":"cut' }, finish_reason: 'length' }] };
    }, async (baseUrl) => {
      const passages = [{ id: 'p1', text: 'A passage.' }];
      const result = await requestWriterResult(baseUrl, buildWriterRequest({ question: 'Question?', passages }), 'qwen', passages);
      expect(result).toEqual({ citedQuoteCount: 0, matchedQuoteCount: 0, quoteValidity: 0, details: [], reason: expect.stringContaining('finish_reason'), invalidResponse: true });
    });
  });
});
