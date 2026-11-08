const WORDS = ['amber', 'anchor', 'arc', 'ash', 'atlas', 'birch', 'blue', 'cairn', 'cedar', 'circle', 'cloud', 'copper', 'delta', 'dune', 'echo', 'ember', 'fern', 'field', 'flint', 'forest', 'glass', 'harbor', 'hollow', 'island', 'ivory', 'jade', 'lake', 'linen', 'maple', 'marble', 'meadow', 'mercury', 'north', 'oak', 'ocean', 'olive', 'opal', 'orbit', 'paper', 'pine', 'quartz', 'quiet', 'river', 'salt', 'silver', 'stone', 'summer', 'timber', 'vale', 'willow'];

/** Creates repeatable, varied text without storing a large prompt fixture. */
export function generateDeterministicPrompt(seed: number, wordCount: number): string {
  let state = seed >>> 0;
  const next = (): number => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };
  return Array.from({ length: wordCount }, () => WORDS[next() % WORDS.length]).join(' ');
}

export function median(values: number[]): number {
  if (values.length === 0) throw new Error('cannot calculate median of no values');
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}
