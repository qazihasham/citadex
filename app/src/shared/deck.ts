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
export type SlideLayout = 'Title' | 'Agenda' | 'Section divider' | 'Bullets' | 'Two columns' | 'Statement' | 'Quote' | 'Definition' | 'Question' | 'Big number' | 'Number row' | 'Text and picture' | 'Picture and text' | 'Full picture' | 'Picture with caption' | 'Two pictures' | 'Picture grid' | 'Comparison' | 'Pros and cons' | 'Steps' | 'Timeline' | 'Cards' | 'Cause and effect' | 'Code' | 'Recap' | 'Sources' | 'Closing';
type SlideBase = { title: string; kicker?: string; bullets: DeckBullet[]; citations: DeckCitation[];
  /** Stable span ids for layout fields, keyed by their path (e.g. cards.0 or code). */
  spanIds?: Record<string, string>;
  /** Scene preparation diagnostics, retained per slide for the stills manifest. */
  overflow?: string[];
  /** Citation indices for individual layout fields, e.g. cards.0.text. */
  fieldCitationMarkers?: Record<string, string[]>;
  picture?: DeckPicture; notes: string; continuationOf?: string; kind?: 'title' | 'content' | 'recap' | 'Sources' };
/** Internal to Slides to video: one deck page of a Source. Never a Slides layout, so the planner never offers or accepts it. */
export type SourcePageLayout = 'SourcePage';
type LayoutSlide<L extends SlideLayout | SourcePageLayout, F = Record<never, never>> = SlideBase & { layout: L } & F;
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
  | LayoutSlide<'Text and picture' | 'Picture and text', { picture: DeckPicture }>
  | LayoutSlide<'Full picture', { picture: DeckPicture }>
  | LayoutSlide<'Picture with caption', { picture: DeckPicture; caption?: string }>
  | LayoutSlide<'Two pictures' | 'Picture grid', {
      pictures: Array<{ picture: DeckPicture; label: string }>;
      /** Original grid labels keep caption measurements consistent across continuation pages. */
      pictureGridLabels?: string[];
    }>
  | LayoutSlide<'Comparison', { sides: [{ heading: string; points: string[] }, { heading: string; points: string[] }] }>
  | LayoutSlide<'Pros and cons', { pros: string[]; cons: string[] }>
  | LayoutSlide<'Steps', { steps: string[] }>
  | LayoutSlide<'Timeline', { points: Array<{ date: string; text: string }> }>
  | LayoutSlide<'Cards', { cards: Array<{ heading: string; text: string }> }>
  | LayoutSlide<'Cause and effect', { cause: string; effects: string[] }>
  | LayoutSlide<'Code', { code: string; language: string; lineNumbers: Array<number | '…'>; credit: string }>
  | LayoutSlide<'Recap'>
  | LayoutSlide<'Sources'>
  | LayoutSlide<'Closing', { takeaway: string; notebookName?: string }>
  | LayoutSlide<'SourcePage', { pageNumber: number; image: string; width: number; height: number; spans: SourceDeckTextSpan[]; imageOnly: boolean }>;
export type LegacyDeckSlide = SlideBase & { kind: 'title' | 'content' | 'recap' | 'Sources'; layout?: undefined };
export type DeckSlide = LayoutDeckSlide | LegacyDeckSlide;
export type Deck = {
  id: string;
  title: string;
  theme: ThemeValues;
  illustrationNotice?: 'Made without Illustrations';
  style: { illustrationStyle?: string; illustrationPalette?: string; bulletLimit?: 5 | 8 };
  slides: DeckSlide[];
};

export type SourceDeckTextSpan = {
  id: string;
  text: string;
  box: { x: number; y: number; width: number; height: number };
};

export type SourceDeckPage = {
  image: string;
  width: number;
  height: number;
  text: string;
  spans: SourceDeckTextSpan[];
  imageOnly: boolean;
};

/** A deck imported from a Source, preserving its original page image and text geometry. */
export type SourceDeck = {
  kind: 'source';
  id: string;
  title: string;
  pages: SourceDeckPage[];
};

