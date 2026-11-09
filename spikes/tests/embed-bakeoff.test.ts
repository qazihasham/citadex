import { describe, expect, it } from 'vitest';
import { cutPassages, passageMatchesQuote, calculateRetrievalMetrics, labelSpeedPapers } from '../src/embed-bakeoff';
import { createServer } from 'node:http';
import { embedTexts } from '../src/embed-bakeoff';

describe('cutPassages', () => {
  it('cuts page text into passages near 250 words and retains page provenance', () => {
    const words = Array.from({ length: 401 }, (_, index) => `word${index}`);
    const passages = cutPassages([{ text: words.join(' '), page: 7 }]);

    expect(passages.map(({ text }) => text.split(/\s+/).length)).toEqual([201, 200]);
    expect(passages.map(({ page }) => page)).toEqual([7, 7]);
  });
});

describe('passageMatchesQuote', () => {
  it('matches whitespace and pdfium line-break hyphens across a passage and its neighbour', () => {
    const passages = [
      { id: 'p1', source: 'paper.pdf', page: 2, text: 'The method uses inter' },
      { id: 'p2', source: 'paper.pdf', page: 2, text: '\uFFFE national validation with held-out samples.' },
    ];

    expect(passageMatchesQuote(passages, 0, 'The method uses international   validation with held-out samples.')).toBe(true);
  });

  it('does not join passages from different Sources', () => {
    const passages = [
      { id: 'p1', source: 'one.pdf', page: 2, text: 'The method uses inter' },
      { id: 'p2', source: 'two.pdf', page: 2, text: '\uFFFE national validation.' },
    ];

    expect(passageMatchesQuote(passages, 0, 'The method uses international validation.')).toBe(false);
  });
});

describe('calculateRetrievalMetrics', () => {
  it('reports recall@5 and reciprocal rank at 10 across question answer quotes', () => {
    const metrics = calculateRetrievalMetrics([
      { questionId: 'q1', rankedPassageIds: ['p3', 'p2', 'p1'], answerPassageIds: ['p2'] },
      { questionId: 'q2', rankedPassageIds: ['p1', 'p3'], answerPassageIds: ['missing'] },
    ]);

    expect(metrics).toEqual({ questionCount: 2, recallAt5: 0.5, mrrAt10: 0.25 });
  });
});

describe('labelSpeedPapers', () => {
  it('labels papers in sorted filename order without exposing their names', () => {
    expect(labelSpeedPapers([
      { paper: 'z-private.pdf', passages: 3 },
      { paper: 'a-private.pdf', passages: 2 },
    ])).toEqual([
      { paper: 'paper-01', passages: 2 },
      { paper: 'paper-02', passages: 3 },
    ]);
  });
});

describe('embedTexts', () => {
  it('sends a batch to the OpenAI embeddings endpoint and returns vectors in input order', async () => {
    const server = createServer(async (request, response) => {
      let body = '';
      for await (const part of request) body += part;
      expect(request.url).toBe('/v1/embeddings');
      expect(JSON.parse(body)).toEqual({ input: ['first', 'second'] });
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ data: [
        { index: 1, embedding: [0, 1] },
        { index: 0, embedding: [1, 0] },
      ] }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (address === null || typeof address === 'string') throw new Error('test server did not bind');
    try {
      await expect(embedTexts(`http://127.0.0.1:${address.port}`, ['first', 'second']))
        .resolves.toEqual([[1, 0], [0, 1]]);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
