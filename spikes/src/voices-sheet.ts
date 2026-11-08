export interface VoiceSheetCandidate {
  name: string;
  model: string;
  seedOrPreset: string;
  durationSeconds: number;
  filePath: string;
}

function cell(value: string): string {
  return value.replaceAll('|', '\\|').replaceAll('\r', ' ').replaceAll('\n', ' ');
}

export function buildVoicesSheet(candidates: VoiceSheetCandidate[]): string {
  return [
    'Listen to every clip and mark one choice for Host A and one for Host B.',
    '',
    '| Name | Model | Seed or preset | Duration (seconds) | Full file path | Host A | Host B |',
    '| --- | --- | --- | ---: | --- | --- | --- |',
    ...candidates.map((candidate) =>
      `| ${cell(candidate.name)} | ${cell(candidate.model)} | ${cell(candidate.seedOrPreset)} | ${candidate.durationSeconds} | ${cell(candidate.filePath)} |  |  |`,
    ),
    '',
  ].join('\n');
}
