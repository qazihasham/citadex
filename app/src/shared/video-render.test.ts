import { describe, expect, test } from 'vitest'
import type { VideoRenderPlan } from './video-render-plan'
import { aspectOfFormat, videoFileName, videoRenderManifest, videoSize, withPictureFiles } from './video-render'

const plan = (): VideoRenderPlan => ({
  aspect: 'landscape', timings: [], sentences: [{ sentenceId: 's1', slideIndex: 1, file: 'line.wav', startSeconds: 1.5, endSeconds: 3 }],
  slides: [{ slideIndex: 0, enterSeconds: 0 }, { slideIndex: 1, enterSeconds: 0.5 }], durationSeconds: 4, frames: 120,
  scenes: { showCitations: true, slides: [
    { id: 'a', enterAt: 0, title: 'Figure', bullets: [], cues: [], figure: { src: 'citadex-media://figures/f1', alt: '', credit: 'Study' },
      layoutData: { layout: 'Picture with caption', title: 'Figure', bullets: [], notes: '', citations: [], picture: { kind: 'source-figure', src: 'citadex-media://figures/f1', credit: 'Study' } } as never },
    { id: 'b', enterAt: 1, title: 'Grid', bullets: [], cues: [], illustration: { src: 'citadex-media://illustrations/i1', alt: '' },
      layoutData: { layout: 'Picture grid', title: 'Grid', bullets: [], notes: '', citations: [], pictures: [
        { picture: { kind: 'illustration', src: 'citadex-media://illustrations/i1' }, label: 'One' },
        { picture: { kind: 'illustration', src: 'citadex-media://illustrations/other' }, label: 'Two' },
      ] } as never },
  ] },
})

describe('video formats', () => {
  test('maps the chosen format to the scene aspect, output size and file name', () => {
    expect(aspectOfFormat('16:9')).toBe('landscape')
    expect(aspectOfFormat('9:16')).toBe('portrait')
    expect(() => aspectOfFormat('4:3' as never)).toThrow('Unknown video format')
    expect(videoSize('landscape')).toEqual({ width: 1920, height: 1080 })
    expect(videoSize('portrait')).toEqual({ width: 1080, height: 1920 })
    expect(videoFileName('portrait')).toBe('video-portrait.mp4')
  })
})

describe('withPictureFiles', () => {
  test('points every picture of the plan at its file without changing the original', () => {
    const original = plan()
    const resolved = withPictureFiles(original, { 'citadex-media://figures/f1': 'data:image/png;base64,F1', 'citadex-media://illustrations/i1': 'data:image/png;base64,I1' })
    const [figure, grid] = resolved.scenes.slides
    expect(figure.figure?.src).toBe('data:image/png;base64,F1')
    expect((figure.layoutData as { picture: { src: string } }).picture.src).toBe('data:image/png;base64,F1')
    expect(grid.illustration?.src).toBe('data:image/png;base64,I1')
    const pictures = (grid.layoutData as { pictures: Array<{ picture: { src: string } }> }).pictures
    expect(pictures.map(item => item.picture.src)).toEqual(['data:image/png;base64,I1', 'citadex-media://illustrations/other'])
    expect(original.scenes.slides[0].figure?.src).toBe('citadex-media://figures/f1')
  })
})

describe('videoRenderManifest', () => {
  test('is exactly the render.json contract the acceptance checker reads', () => {
    expect(videoRenderManifest(plan(), 'video-landscape.mp4', 42.5)).toEqual({
      format: 'landscape', file: 'video-landscape.mp4', width: 1920, height: 1080, fps: 30, frames: 120, durationSeconds: 4,
      slides: [{ slideIndex: 0, enterSeconds: 0 }, { slideIndex: 1, enterSeconds: 0.5 }],
      sentences: [{ sentenceId: 's1', slideIndex: 1, startSeconds: 1.5, endSeconds: 3 }],
      renderSeconds: 42.5,
    })
    expect(Object.keys(videoRenderManifest(plan(), 'x.mp4', 1))).toEqual(['format', 'file', 'width', 'height', 'fps', 'frames', 'durationSeconds', 'slides', 'sentences', 'renderSeconds'])
  })
})

describe('withPictureFiles for Source pages', () => {
  test('points a SourcePage image at its file without changing the original', () => {
    const original = plan()
    original.scenes.slides.push({ id: 'c', enterAt: 1, title: 'Page', bullets: [], cues: [],
      layoutData: { layout: 'SourcePage', title: 'Page', pageNumber: 1, image: 'C:/pages/page-001.png', width: 10, height: 10, spans: [], imageOnly: true, bullets: [], notes: '', citations: [] } as never })
    const resolved = withPictureFiles(original, { 'C:/pages/page-001.png': 'data:image/png;base64,P1' })
    expect((resolved.scenes.slides[2].layoutData as { image: string }).image).toBe('data:image/png;base64,P1')
    expect((original.scenes.slides[2].layoutData as { image: string }).image).toBe('C:/pages/page-001.png')
  })
})
