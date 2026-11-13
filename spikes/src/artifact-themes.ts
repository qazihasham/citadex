import path from 'node:path';
import type { IllustrationPrompts, IllustrationStyle, IllustrationSubject } from './illustrations';

export const ARTIFACT_THEMES = [
  { id: 'paper', name: 'Paper', styleId: 'vector', palette: 'warm off-white paper background, dark navy-grey ink, clear blue and coral red accents, small touches of green and amber', fonts: 'Kalam / Atkinson Hyperlegible Next' },
  { id: 'vivid', name: 'Vivid', styleId: 'cartoon', palette: 'soft sky-blue background, deep navy ink, saturated coral, royal blue, emerald green and amber accents', fonts: 'Fredoka / Nunito' },
  { id: 'bold', name: 'Bold', styleId: 'gradient-geometric', palette: 'near-white lavender background, near-black ink, vivid violet, hot pink, cyan and orange accents with smooth gradients', fonts: 'Space Grotesk / Inter' },
  { id: 'calm', name: 'Calm', styleId: 'flat-design-illustration', palette: 'soft cool-grey background, slate ink, muted cornflower blue, burnt orange and teal accents, low saturation', fonts: 'Plus Jakarta Sans / Inter' },
  { id: 'whiteboard', name: 'Whiteboard', styleId: 'marker-outline', palette: 'pure white background, black marker lines, a few blue, red and green marker accents', fonts: 'Permanent Marker / Patrick Hand' },
  { id: 'cozy', name: 'Cozy', styleId: 'soft-3d-clay', palette: 'warm cream background, warm brown ink, terracotta, sage green, soft pink and honey accents, pastel and gentle', fonts: 'Quicksand / Nunito' },
  { id: 'academic', name: 'Academic', styleId: 'monoline-spot-colour', palette: 'ivory background, dark navy ink, deep navy and burgundy accents, a little forest green and ochre', fonts: 'Source Serif 4 / Source Sans 3' },
  { id: 'night', name: 'Night', styleId: 'tech-hard-outline', palette: 'dark charcoal background, near-white lines, bright cyan, lime, pink and amber accents', fonts: 'IBM Plex Sans' },
] as const;

export type ArtifactTheme = typeof ARTIFACT_THEMES[number];
export type ThemePromptInput = Pick<IllustrationPrompts, 'suffix' | 'seedBase'> & {
  subjects: IllustrationSubject[];
  styles: Array<IllustrationStyle & { sheet?: string }>;
};

export function buildArtifactThemePrompt(subject: string, sheet: string, palette: string, suffix: string): string {
  return [subject, sheet, `colours: ${palette}`, suffix].map((part) => part.trim()).filter(Boolean).join(', ');
}

export function planArtifactThemeJobs(prompts: ThemePromptInput) {
  const subjects = ['heart-mind', 'sensor'].map((id) => {
    const subject = prompts.subjects.find((item) => item.id === id);
    if (!subject) throw new Error(`missing sample Illustration subject: ${id}`);
    return subject;
  });
  return ARTIFACT_THEMES.flatMap((theme, themeIndex) => {
    const style = prompts.styles.find((item) => item.id === theme.styleId);
    if (!style?.sheet?.trim()) throw new Error(`default Illustration style ${theme.styleId} has no sheet`);
    return subjects.map((subject) => ({ theme, style: { ...style, sheet: style.sheet! }, subject, seed: prompts.seedBase + themeIndex }));
  });
}

export interface SampleScenes {
  slides: Array<{ id: string; illustration?: { src: string; alt: string }; [key: string]: unknown }>;
  [key: string]: unknown;
}

export function createArtifactThemeScenes<T extends SampleScenes>(scenes: T, themeId: string, outputDirectory: string): T {
  if (!ARTIFACT_THEMES.some((theme) => theme.id === themeId)) throw new Error(`unknown Artifact theme: ${themeId}`);
  const subjectsBySlide = new Map([['intro', 'heart-mind'], ['wesad', 'sensor']]);
  return {
    ...scenes,
    slides: scenes.slides.map((slide) => {
      const subjectId = subjectsBySlide.get(slide.id);
      if (!subjectId || !slide.illustration) return slide;
      return { ...slide, illustration: { ...slide.illustration, src: path.join(outputDirectory, `${subjectId}.png`).replaceAll('\\', '/') } };
    }),
  };
}
