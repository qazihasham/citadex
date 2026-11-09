import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface SeededError {
  id: string;
  category: string;
  source_claim_id: string;
  unit: string;
  quote: string;
  source: string;
}

describe('seeded-error fixture', () => {
  it('provides 56 individually written units with intact golden evidence and BOM-free UTF-8', () => {
    const directory = new URL('../../fixtures/golden/', import.meta.url);
    const bytes = readFileSync(new URL('seeded-errors.json', directory));
    expect([...bytes.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
    const errors = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as SeededError[];
    const papers = readdirSync(directory).filter((name) => name.endsWith('.claims.json')).map((name) =>
      JSON.parse(readFileSync(new URL(name, directory), 'utf8')) as {
        source: string; claims: Array<{ id: string; claim: string; quote: string }>;
      });
    expect(errors).toHaveLength(56);
    expect(new Set(errors.map((error) => error.id)).size).toBe(56);
    expect(new Set(errors.map((error) => error.unit)).size).toBe(56);
    const counts = new Map<string, number>();
    for (const error of errors) {
      expect(Object.keys(error).sort()).toEqual(['category', 'id', 'quote', 'source', 'source_claim_id', 'unit']);
      counts.set(error.category, (counts.get(error.category) ?? 0) + 1);
      expect(error.unit).not.toMatch(/Mars researchers|It is false that|Moon controls|every population, species, and setting|999999/);
      const paper = papers.find((candidate) => candidate.source === error.source);
      const claim = paper?.claims.find((candidate) => candidate.id === error.source_claim_id);
      expect(claim, error.id).toBeDefined();
      if (error.category === 'wrong passage') {
        expect(error.unit, error.id).toBe(claim!.claim);
        expect(error.quote, error.id).not.toBe(claim!.quote);
        expect(paper!.claims.some((candidate) => candidate.quote === error.quote), error.id).toBe(true);
      } else {
        expect(error.quote, error.id).toBe(claim!.quote);
      }
    }
    expect(Object.fromEntries(counts)).toEqual({
      'number or unit changed': 8,
      'entity, author or paper swapped': 8,
      'negation flipped': 8,
      'invented cause or mechanism': 8,
      'over-generalisation': 8,
      'wrong passage': 8,
      'fact smuggled into a connective line': 8,
    });
  });
});
