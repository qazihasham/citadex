import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { estimatedMinutes, toMossText, toVibeVoiceText, wordCount, type DialogueTurn } from '../src/dialogue';

describe('dialogue converters', () => {
  const turns = [
    { speaker: 'A', text: 'Um, the first result was surprising.' },
    { speaker: 'A', text: 'We checked it twice.' },
    { speaker: 'B', text: 'You know, that changes the question.' },
  ] as const;

  it('keeps MOSS speaker tags tied to each turn, including repeated speakers', () => {
    expect(toMossText(turns)).toBe('[S1] Um, the first result was surprising. [S1] We checked it twice. [S2] You know, that changes the question.');
  });

  it('formats one VibeVoice speaker line per turn', () => {
    const text = toVibeVoiceText(turns);
    expect(text).toBe('Speaker 1: Um, the first result was surprising.\nSpeaker 1: We checked it twice.\nSpeaker 2: You know, that changes the question.');
    expect(text.split('\n').every((line) => /^Speaker\s+(\d+)\s*:\s*(.*)$/i.test(line))).toBe(true);
  });

  it('counts spoken words and estimates duration at the requested pace', () => {
    expect(wordCount(turns)).toBe(16);
    expect(estimatedMinutes(turns)).toBeCloseTo(16 / 180);
    expect(estimatedMinutes(turns, 10)).toBe(1.6);
  });
});

describe('bake-off scripts', () => {
  const scripts = [
    { path: '../voices/scripts/two-host-2min.json', min: 270, max: 330 },
    { path: '../voices/scripts/two-host-10min.json', min: 1500, max: Infinity },
  ];

  for (const script of scripts) {
    it(`${script.path} has the requested dialogue shape and content`, async () => {
      const turns = JSON.parse(await readFile(new URL(script.path, import.meta.url), 'utf8')) as DialogueTurn[];
      const spokenText = turns.map((turn) => turn.text).join(' ');

      expect(turns.length).toBeGreaterThan(0);
      expect(turns.every((turn) => ['A', 'B'].includes(turn.speaker) && typeof turn.text === 'string')).toBe(true);
      expect(toVibeVoiceText(turns).split('\n').every((line) => /^Speaker\s+(\d+)\s*:\s*(.*)$/i.test(line))).toBe(true);
      expect(wordCount(turns)).toBeGreaterThanOrEqual(script.min);
      expect(wordCount(turns)).toBeLessThanOrEqual(script.max);
      expect(spokenText.match(/37 percent/g)).toHaveLength(1);
      expect(turns.some((turn, index) => turn.text.endsWith('—') && turns[index + 1]?.text.startsWith('And '))).toBe(true);
      expect(spokenText).toMatch(/Mara/);
    });
  }
});
