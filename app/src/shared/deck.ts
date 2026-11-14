export type ThemeValues = {
  id?: string;
  tokens: Readonly<Record<`at-${string}`, string>>;
  illustrationStyle?: string;
  illustrationPalette?: string;
  portraitTokens?: Readonly<Record<`at-${string}`, string>>;
};

export type DeckBullet = {
  id: string;
  text: string;
  spanId?: string;
  citationMarkers?: string[];
  strong?: string[];
  highlight?: string;
  subBullets: Array<{ id: string; text: string; spanId?: string; citationMarkers?: string[] }>;
};

export type DeckCitation = {
  marker: string;
  sourceId: string;
  label: string;
  spanId?: string;
  citation?: import('../main/grounding').Citation;
};
export type DeckPicture =
  | { kind: "source-figure"; src: string; alt: string; credit: string }
  | { kind: "illustration"; src: string; alt: string };
export type DeckSlide = {
  kind: "title" | "content" | "recap" | "Sources";
  title: string;
  kicker?: string;
  bullets: DeckBullet[];
  citations: DeckCitation[];
  picture?: DeckPicture;
  notes: string;
};
export type Deck = {
  id: string;
  title: string;
  theme: ThemeValues;
  style: { illustrationStyle?: string; illustrationPalette?: string; bulletLimit?: 5 | 8 };
  slides: DeckSlide[];
};
