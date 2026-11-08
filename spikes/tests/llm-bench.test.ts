import { describe, expect, it } from 'vitest';
import { generateDeterministicPrompt } from '../src/llm-bench';

describe('generateDeterministicPrompt', () => {
  it('produces the same text for the same seed and word count', () => {
    expect(generateDeterministicPrompt(481516, 32)).toBe(generateDeterministicPrompt(481516, 32));
  });
});
