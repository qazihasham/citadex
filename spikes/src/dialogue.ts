export type DialogueTurn = {
  speaker: 'A' | 'B' | number;
  text: string;
};

function hostNumber(speaker: DialogueTurn['speaker']): number {
  return speaker === 'A' ? 1 : speaker === 'B' ? 2 : speaker;
}

function fillHostNames(text: string, names: readonly string[]): string {
  return text.replace(/\{\{host([1-4])\}\}/gi, (placeholder, host: string) => names[Number(host) - 1] ?? placeholder);
}

export function toMossText(turns: readonly DialogueTurn[]): string {
  return turns.map(({ speaker, text }) => `[S${hostNumber(speaker)}] ${text}`).join(' ');
}

export function toVibeVoiceText(turns: readonly DialogueTurn[], names?: readonly string[]): string {
  return turns.map(({ speaker, text }) => {
    const host = hostNumber(speaker);
    if (!Number.isInteger(host) || host < 1 || host > 4 || (names && host > names.length)) {
      throw new Error(`Host ${host} is outside the available Host slots`);
    }
    return `Speaker ${host}: ${names ? fillHostNames(text, names) : text}`;
  }).join('\n');
}

export function wordCount(turns: readonly DialogueTurn[]): number {
  return turns.reduce((total, { text }) => total + (text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0), 0);
}

export function estimatedMinutes(turns: readonly DialogueTurn[], wpm = 180): number {
  return wordCount(turns) / wpm;
}
