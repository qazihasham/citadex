import { describe, expect, it } from 'vitest';
import { ARTIFACT_THEMES, buildArtifactThemePrompt, createArtifactThemeScenes, planArtifactThemeJobs } from '../src/artifact-themes';

describe('Artifact theme illustration prompts', () => {
  it('adds the theme palette after the style sheet and before the no-text suffix', () => {
    expect(buildArtifactThemePrompt('heart linked to brain', 'flat shapes', 'warm paper and coral', 'no text'))
      .toBe('heart linked to brain, flat shapes, colours: warm paper and coral, no text');
  });

  it('plans two subjects for each theme in its default Illustration style', () => {
    const jobs = planArtifactThemeJobs({
      suffix: 'no text', seedBase: 4242,
      subjects: [{ id: 'heart-mind', text: 'heart' }, { id: 'sensor', text: 'sensor' }],
      styles: ARTIFACT_THEMES.map(({ styleId }) => ({ id: styleId, phrase: styleId, sheet: `sheet for ${styleId}` })),
    });
    expect(jobs).toHaveLength(16);
    expect(jobs.slice(0, 2).map(({ theme, style, subject, seed }) => [theme.id, style.id, subject.id, seed])).toEqual([
      ['paper', 'vector', 'heart-mind', 4242], ['paper', 'vector', 'sensor', 4242],
    ]);
    expect(jobs[2]).toMatchObject({ theme: { id: 'vivid' }, style: { id: 'cartoon' }, seed: 4243 });
  });
});

describe('per-theme scene files', () => {
  it('points both sample Illustrations at the theme output while retaining all other scene data', () => {
    const scenes = { slides: [
      { id: 'intro', illustration: { src: 'old/heart-mind.png', alt: 'Heart' } },
      { id: 'wesad', illustration: { src: 'old/sensor.png', alt: 'Sensor' } },
      { id: 'closing', bullets: [] },
    ] };
    const themed = createArtifactThemeScenes(scenes, 'night', 'C:/Citadex/spike-work/m2/themes/night');
    expect(themed.slides[0].illustration).toEqual({ src: 'C:/Citadex/spike-work/m2/themes/night/heart-mind.png', alt: 'Heart' });
    expect(themed.slides[1].illustration?.src).toBe('C:/Citadex/spike-work/m2/themes/night/sensor.png');
    expect(themed.slides[2]).toEqual({ id: 'closing', bullets: [] });
    expect(scenes.slides[0].illustration?.src).toBe('old/heart-mind.png');
  });
});
