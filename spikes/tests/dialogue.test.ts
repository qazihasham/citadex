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

  it('converts numbered Hosts and fills Voice name placeholders', () => {
    expect(toVibeVoiceText([
      { speaker: 1, text: 'Hello, {{host2}}.' },
      { speaker: 2, text: 'Thanks, {{host1}}.' },
      { speaker: 4, text: '{{host4}} here.' },
    ], ['Mara', 'Ivo', 'Ren', 'Sol'])).toBe(
      'Speaker 1: Hello, Ivo.\nSpeaker 2: Thanks, Mara.\nSpeaker 4: Sol here.',
    );
  });

  it('rejects a Host outside the provided name list or the four Host slots', () => {
    expect(() => toVibeVoiceText([{ speaker: 3, text: 'Hello.' }], ['Mara', 'Ivo'])).toThrow(/Host 3/);
    expect(() => toVibeVoiceText([{ speaker: 5, text: 'Hello.' }], ['Mara', 'Ivo', 'Ren', 'Sol', 'Tao'])).toThrow(/Host 5/);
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
      expect(turns.every((turn) => (turn.speaker === 'A' || turn.speaker === 'B') && typeof turn.text === 'string')).toBe(true);
      expect(toVibeVoiceText(turns).split('\n').every((line) => /^Speaker\s+(\d+)\s*:\s*(.*)$/i.test(line))).toBe(true);
      expect(wordCount(turns)).toBeGreaterThanOrEqual(script.min);
      expect(wordCount(turns)).toBeLessThanOrEqual(script.max);
      expect(spokenText.match(/37 percent/g)).toHaveLength(1);
      expect(turns.some((turn, index) => turn.text.endsWith('—') && turns[index + 1]?.text.startsWith('And '))).toBe(true);
      expect(spokenText).toMatch(/Mara/);
    });
  }
});

describe('multi-Host bake-off scripts', () => {
  const scripts = [
    { path: '../voices/scripts/three-host-2min.json', hosts: 3, targetWords: 330 },
    { path: '../voices/scripts/four-host-2min.json', hosts: 4, targetWords: 330 },
    { path: '../voices/scripts/four-host-10min.json', hosts: 4, targetWords: 2300 },
  ];

  for (const script of scripts) {
    it(`${script.path} never has a Host address their own name`, async () => {
      const turns = JSON.parse(await readFile(new URL(script.path, import.meta.url), 'utf8')) as DialogueTurn[];

      for (const [index, turn] of turns.entries()) {
        expect(turn.text, `Host ${turn.speaker} in turn ${index + 1}`).not.toContain(`{{host${turn.speaker}}}`);
      }
    });

    it(`${script.path} covers each Host and addresses each by name at the requested length`, async () => {
      const turns = JSON.parse(await readFile(new URL(script.path, import.meta.url), 'utf8')) as DialogueTurn[];
      const spokenText = turns.map(({ text }) => text).join(' ');
      const spokenHosts = new Set(turns.map(({ speaker }) => speaker));

      expect(spokenHosts).toEqual(new Set(Array.from({ length: script.hosts }, (_, index) => index + 1)));
      expect(toVibeVoiceText(turns, ['Mara', 'Ivo', 'Nia', 'Pavel']).split('\n')).toHaveLength(turns.length);
      for (let host = 1; host <= script.hosts; host++) {
        expect(spokenText.match(new RegExp(`\\{\\{host${host}\\}\\}`, 'g'))?.length ?? 0).toBeGreaterThanOrEqual(2);
      }
      expect(wordCount(turns)).toBeGreaterThanOrEqual(script.targetWords * 0.85);
      expect(wordCount(turns)).toBeLessThanOrEqual(script.targetWords * 1.15);
    });
  }
});
