import { expect, test } from 'vitest'
import { canUseLocalFonts, canUseRendererPermission } from './local-fonts-permission'

test('local fonts are allowed only for the renderer origin or packaged app page', () => {
  expect(canUseLocalFonts('http://localhost:5173/settings', 'http://localhost:5173', false)).toBe(true)
  expect(canUseLocalFonts('http://localhost:5174/', 'http://localhost:5173', false)).toBe(false)
  expect(canUseLocalFonts('file:///app/renderer/index.html', 'null', true, 'file:///app/renderer/index.html')).toBe(true)
  expect(canUseLocalFonts('https://example.com/', 'https://example.com', false)).toBe(false)
})

test('fullscreen permission is restricted to the app renderer', () => {
  expect(canUseRendererPermission('fullscreen', 'http://localhost:5173/video', 'http://localhost:5173', false)).toBe(true)
  expect(canUseRendererPermission('fullscreen', 'http://localhost:5174/video', 'http://localhost:5173', false)).toBe(false)
  expect(canUseRendererPermission('fullscreen', 'https://example.com/', 'https://example.com', false)).toBe(false)
  expect(canUseRendererPermission('fullscreen', 'file:///app/renderer/index.html', 'null', true, 'file:///app/renderer/index.html')).toBe(true)
  expect(canUseRendererPermission('media', 'http://localhost:5173/', 'http://localhost:5173', false)).toBe(false)
})
