// @vitest-environment jsdom
import { expect, it } from 'vitest'
import type { Aspect } from './timeline'
import { assertSceneSafeArea } from './stills'

function scene(layout: string, aspect: Aspect) {
  const width = aspect === 'landscape' ? 1920 : 1080
  const height = aspect === 'landscape' ? 1080 : 1920
  const page = document.createElement('section')
  page.dataset.layout = layout
  page.dataset.aspect = aspect
  Object.defineProperty(page, 'clientWidth', { value: width })
  Object.defineProperty(page, 'clientHeight', { value: height })
  page.style.setProperty('--at-safe-x', '20px')
  page.style.setProperty('--at-safe-y', '30px')
  document.body.append(page)
  const part = (className: string, x: number, y: number, partWidth: number, partHeight: number) => {
    const element = document.createElement('div')
    element.className = className
    element.getBoundingClientRect = () => ({
      x, y, width: partWidth, height: partHeight, top: y, left: x, right: x + partWidth, bottom: y + partHeight,
      toJSON: () => ({}),
    })
    page.append(element)
    return element
  }
  return { page, width, height, part }
}

it.each(['landscape', 'portrait'] as const)('exempts only the Full picture bleed frame and still checks its band in %s', aspect => {
  const { page, width, height, part } = scene('Full picture', aspect)
  part('scene-media scene-illustration', 0, 0, width, height)
  part('scene-full-picture-band', 20, height - 130, width - 40, 100)
  expect(() => assertSceneSafeArea(page, 'paper', aspect, 14)).not.toThrow()
})

it('still rejects a Full picture band outside the safe area', () => {
  const { page, width, height, part } = scene('Full picture', 'landscape')
  part('scene-media scene-illustration', 0, 0, width, height)
  part('scene-full-picture-band', 20, height - 80, width - 40, 100)
  expect(() => assertSceneSafeArea(page, 'paper', 'landscape', 14)).toThrow('Scene overflows its safe area: paper/landscape/14: scene-full-picture-band')
})

it('does not exempt media on other layouts or a figure frame on Full picture', () => {
  const otherLayout = scene('Picture with caption', 'landscape')
  otherLayout.part('scene-media scene-illustration', 0, 0, otherLayout.width, otherLayout.height)
  expect(() => assertSceneSafeArea(otherLayout.page, 'paper', 'landscape', 1)).toThrow('Scene overflows its safe area')

  const figure = scene('Full picture', 'landscape')
  figure.part('scene-media scene-figure', 0, 0, figure.width, figure.height)
  expect(() => assertSceneSafeArea(figure.page, 'paper', 'landscape', 1)).toThrow('Scene overflows its safe area')
})
