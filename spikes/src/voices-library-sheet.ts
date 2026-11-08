export interface VoiceLibrarySheetVoice {
  name: string;
  description: string;
  filePath: string;
}

export interface VoiceLibrarySheetCandidate extends VoiceLibrarySheetVoice {
  seed: number;
  durationSeconds: number;
}

export interface VoiceLibrarySheetOptions {
  fixedVoices: VoiceLibrarySheetVoice[];
  candidates: VoiceLibrarySheetCandidate[];
}

function cell(value: string): string {
  return value.replaceAll('|', '\\|').replaceAll('\r', ' ').replaceAll('\n', ' ');
}

export function buildVoiceLibrarySheet(options: VoiceLibrarySheetOptions): string {
  const fixedRows = options.fixedVoices.map((voice) =>
    `| ${cell(voice.name)} | ${cell(voice.description)} |  |  | ${cell(voice.filePath)} | already picked |  |  |`,
  );
  const candidateRows = options.candidates.map((candidate) =>
    `| ${cell(candidate.name)} | ${cell(candidate.description)} | ${candidate.seed} | ${candidate.durationSeconds} | ${cell(candidate.filePath)} |  |  |  |`,
  );
  return [
    '# Voice library candidates',
    '',
    '| Name | Description | Seed | Duration (seconds) | Full file path | Status | Pick (one per name) | Rename to (optional) |',
    '| --- | --- | ---: | ---: | --- | --- | --- | --- |',
    ...fixedRows,
    ...candidateRows,
    '',
  ].join('\n');
}
