export type DialogueTurn = {
  speaker: 'A' | 'B';
  text: string;
};

export function toMossText(turns: readonly DialogueTurn[]): string {
  return turns.map(({ speaker, text }) => `[S${speaker === 'A' ? 1 : 2}] ${text}`).join(' ');
}

export function toVibeVoiceText(turns: readonly DialogueTurn[]): string {
  return turns.map(({ speaker, text }) => `Speaker ${speaker === 'A' ? 1 : 2}: ${text}`).join('\n');
}

export function wordCount(turns: readonly DialogueTurn[]): number {
  return turns.reduce((total, { text }) => total + (text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0), 0);
}

export function estimatedMinutes(turns: readonly DialogueTurn[], wpm = 180): number {
  return wordCount(turns) / wpm;
}
