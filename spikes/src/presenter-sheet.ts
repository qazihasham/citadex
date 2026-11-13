export interface PresenterSheetFinalist {
  model: string;
  audioPath: string;
}

export interface PresenterSheetPlayer extends PresenterSheetFinalist {
  label: string;
}

export interface PresenterSheet {
  players: PresenterSheetPlayer[];
  html: string;
  key: { seed: number; players: Array<{ label: string; model: string; audioPath: string }> };
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

export function buildPresenterSheet(finalists: readonly PresenterSheetFinalist[], seed = 197): PresenterSheet {
  if (finalists.length < 1 || finalists.length > 3) throw new Error('Presenter sheet requires one to three finalists');
  const random = seededRandom(seed);
  const shuffled = [...finalists];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const otherIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[otherIndex]] = [shuffled[otherIndex]!, shuffled[index]!];
  }
  const players = shuffled.map((finalist, index) => ({ ...finalist, label: String.fromCharCode(65 + index) }));
  const html = [
    '<!doctype html>',
    '<html lang="en">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Presenter voice listening sheet</title>',
    '<style>body{font-family:system-ui,sans-serif;max-width:48rem;margin:2rem auto;padding:0 1rem}section{margin:2rem 0}audio{width:100%}</style></head>',
    '<body><h1>Presenter voice listening sheet</h1>',
    ...players.map(({ label }) => `<section><h2>Player ${label}</h2><audio controls preload="none" src="audio-${label}.wav">Audio playback is not supported.</audio></section>`),
    '</body></html>',
    '',
  ].join('\n');
  return {
    players,
    html,
    key: { seed, players: players.map(({ label, model }) => ({ label, model, audioPath: `audio-${label}.wav` })) },
  };
}
