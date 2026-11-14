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
  | { kind: "source-figure"; src: string; alt: string; credit: string; reason?: string }
  | { kind: "illustration"; src: string; alt: string };
export type SlideLayout = 'Title' | 'Agenda' | 'Section divider' | 'Bullets' | 'Two columns' | 'Statement' | 'Quote' | 'Definition' | 'Question' | 'Big number' | 'Number row' | 'Recap' | 'Sources' | 'Closing';
type SlideBase = { title: string; kicker?: string; bullets: DeckBullet[]; citations: DeckCitation[]; picture?: DeckPicture; notes: string; kind?: 'title' | 'content' | 'recap' | 'Sources' };
type LayoutSlide<L extends SlideLayout, F = Record<never, never>> = SlideBase & { layout: L } & F;
export type LayoutDeckSlide =
  | LayoutSlide<'Title', { subtitle?: string; notebookName?: string }>
  | LayoutSlide<'Agenda', { sections: Array<{ number: number | string; title: string }> }>
  | LayoutSlide<'Section divider', { sectionNumber: number | string; sectionTitle: string }>
  | LayoutSlide<'Bullets'>
  | LayoutSlide<'Two columns', { columns: [{ heading: string; bullets: string[] }, { heading: string; bullets: string[] }] }>
  | LayoutSlide<'Statement', { statement: string; highlight?: string }>
  | LayoutSlide<'Quote', { quote: string; credit: string }>
  | LayoutSlide<'Definition', { term: string; definition: string }>
  | LayoutSlide<'Question', { question: string }>
  | LayoutSlide<'Big number', { figure: string; label: string; context: string }>
  | LayoutSlide<'Number row', { numbers: Array<{ value: string; label: string; citationMarkers?: string[] }> }>
  | LayoutSlide<'Recap'>
  | LayoutSlide<'Sources'>
  | LayoutSlide<'Closing', { takeaway: string; notebookName?: string }>;
export type LegacyDeckSlide = SlideBase & { kind: 'title' | 'content' | 'recap' | 'Sources'; layout?: undefined };
export type DeckSlide = LayoutDeckSlide | LegacyDeckSlide;
export type Deck = {
  id: string;
  title: string;
  theme: ThemeValues;
  style: { illustrationStyle?: string; illustrationPalette?: string; bulletLimit?: 5 | 8 };
  slides: DeckSlide[];
};

