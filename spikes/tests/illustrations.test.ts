import { describe, expect, it } from 'vitest';
import {
  buildIllustrationPrompt,
  buildIllustrationSheet,
  planIllustrationJobs,
  runIllustrationGenerationSequence,
  waitForIllustrationServer,
  assertIllustrationImageCount,
} from '../src/illustrations';
import { buildConsistencyPage, buildConsistencyPrompt, planIllustrationConsistencyJobs } from '../src/illustration-consistency';

describe('buildIllustrationPrompt', () => {
  it('combines a subject, the Illustration style phrase, and the required no-text ending', () => {
    expect(buildIllustrationPrompt(
      'a researcher at a desk',
      'watercolour, gentle washes',
      'clean composition, no text, no letters, no numbers, no charts',
    )).toBe('a researcher at a desk, watercolour, gentle washes, clean composition, no text, no letters, no numbers, no charts');
  });
});

describe('illustration consistency planning', () => {
  it('places the style sheet between the subject and suffix', () => {
    expect(buildConsistencyPrompt('a researcher', 'ink, screentone', 'no text'))
      .toBe('a researcher, ink, screentone, no text');
  });

  it('uses one seed for all subjects in each final Illustration style', () => {
    const jobs = planIllustrationConsistencyJobs({
      subjects: [{ id: 'one', text: 'one' }, { id: 'two', text: 'two' }, { id: 'three', text: 'three' }],
      styles: [{ id: 'manga', phrase: 'manga', sheet: 'ink' }, { id: 'vector', phrase: 'vector', sheet: 'shapes' }],
      finalStyles: ['manga', 'vector'], suffix: 'no text', seedBase: 4242,
    });
    expect(jobs.filter(({ method }) => method === 'sheet').map(({ style, subject, seed }) => [style.id, subject.id, seed])).toEqual([
      ['manga', 'one', 4242], ['manga', 'two', 4242], ['manga', 'three', 4242],
      ['vector', 'one', 4243], ['vector', 'two', 4243], ['vector', 'three', 4243],
    ]);
  });
});

describe('buildConsistencyPage', () => {
  it('shows three subjects in A, B, C groups for each Illustration style with image times', () => {
    const items = (['A', 'B', 'C'] as const).flatMap((method) => ['sensor', 'heart', 'activity'].map((subjectId, index) => ({
      styleId: 'manga', styleName: 'Manga', subjectId, subjectName: subjectId,
      method, imagePath: `${method}/${subjectId}.png`, seconds: index + 1,
    })));
    const html = buildConsistencyPage(items, { width: 1280, height: 720 });
    expect(html.match(/<th scope="colgroup" colspan="3">A<\/th>/g)).toHaveLength(1);
    expect(html.match(/<th scope="colgroup" colspan="3">B<\/th>/g)).toHaveLength(1);
    expect(html.match(/<th scope="colgroup" colspan="3">C<\/th>/g)).toHaveLength(1);
    expect(html).toContain('<th scope="row">Manga</th>');
    expect(html).toContain('A/sensor.png');
    expect(html).toContain('B/heart.png');
    expect(html).toContain('C/activity.png');
    expect(html).toContain('1.0 s');
    expect(html).toContain('3.0 s');
  });
});

describe('planIllustrationJobs', () => {
  const prompts = {
    subjects: [{ id: 'one', text: 'subject one' }, { id: 'two', text: 'subject two' }, { id: 'three', text: 'subject three' }],
    styles: Array.from({ length: 14 }, (_, index) => ({ id: `style-${index}`, phrase: `phrase ${index}` })),
    suffix: 'no text',
    seedBase: 4242,
  };

  it('plans both models for every subject and style, with matching seeds', () => {
    const jobs = planIllustrationJobs(prompts);
    expect(jobs).toHaveLength(84);
    expect(jobs.filter((job) => job.style.id === 'style-0').map(({ model, seed }) => [model, seed])).toEqual([
      ['Z-Image Turbo', 4242], ['FLUX.2 klein 4B', 4242],
      ['Z-Image Turbo', 4243], ['FLUX.2 klein 4B', 4243],
      ['Z-Image Turbo', 4244], ['FLUX.2 klein 4B', 4244],
    ]);
  });

  it('filters to the requested Illustration styles for both models', () => {
    const jobs = planIllustrationJobs(prompts, ['style-1', 'style-3', 'style-5']);
    expect(jobs).toHaveLength(18);
    expect([...new Set(jobs.map(({ style }) => style.id))]).toEqual(['style-1', 'style-3', 'style-5']);
  });
});

describe('buildIllustrationSheet', () => {
  it('lays out each style as a row, with model names, paired images, and per-image timings', () => {
    const html = buildIllustrationSheet([
      { styleId: 'manga', styleName: 'manga', subjectId: 'sensor', subjectName: 'Sensor', model: 'Z-Image Turbo', imagePath: 'manga/sensor/z-image.png', seconds: 12.4 },
      { styleId: 'manga', styleName: 'manga', subjectId: 'sensor', subjectName: 'Sensor', model: 'FLUX.2 klein 4B', imagePath: 'manga/sensor/flux.png', seconds: 9.8 },
    ], { width: 1280, height: 720 });

    expect(html).toContain('<th scope="row">manga</th>');
    expect(html).toContain('Z-Image Turbo');
    expect(html).toContain('FLUX.2 klein 4B');
    expect(html).toContain('12.4 s');
    expect(html).toContain('9.8 s');
    expect(html.indexOf('z-image.png')).toBeLessThan(html.indexOf('flux.png'));
  });
});

describe('runIllustrationGenerationSequence', () => {
  it('records the warm-up duration as loadMs and excludes it from image timings', async () => {
    const calls: string[] = [];
    const result = await runIllustrationGenerationSequence(
      ['one', 'two'],
      async () => { calls.push('warm-up'); return 120_000; },
      async (job) => { calls.push(job); return job === 'one' ? 20_000 : 30_000; },
    );

    expect(calls).toEqual(['warm-up', 'one', 'two']);
    expect(result).toEqual({ loadMs: 120_000, imageTimings: [20_000, 30_000] });
  });
});

describe('waitForIllustrationServer', () => {
  it('reports an early server exit instead of waiting for HTTP timeout', async () => {
    await expect(waitForIllustrationServer(
      new Promise(() => {}),
      Promise.resolve({ ok: true as const, code: 1, timedOut: false, wallMs: 50 }),
    )).rejects.toThrow('sd-server exited with code 1 before becoming ready');
  });
});

describe('assertIllustrationImageCount', () => {
  it('throws when fewer images were generated than planned', () => {
    expect(() => assertIllustrationImageCount('Z-Image Turbo', 3, 0)).toThrow(
      'Z-Image Turbo generated 0 of 3 planned images',
    );
  });
});
