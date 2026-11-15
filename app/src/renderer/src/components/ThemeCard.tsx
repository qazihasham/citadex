import { useEffect, useRef, useState } from 'react'
import type { ThemeSnapshot } from '../../../shared/artifact-themes'
import type { Deck, DeckSlide } from '../../../shared/deck'
import { renderDeckPage, renderSceneState } from '../scene/renderer'
import type { SceneState } from '../scene/timeline'
import { Badge } from './Badge'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { Menu } from './Menu'
import { Skeleton } from './Skeleton'
import { TruncatedText } from './TruncatedText'

export type ThemeCardTheme = ThemeSnapshot & { builtIn: boolean; edited: boolean; isDefault: boolean }
export type ThemeCardAction = 'edit' | 'set-default' | 'duplicate' | 'rename' | 'delete' | 'restore-default'
type ThemeCardProps = { theme: ThemeCardTheme; illustrationStyleName: string; onOpen: () => void; onAction: (action: ThemeCardAction) => void }

const sampleSlide: SceneState = {
  time: 0,
  aspect: 'landscape',
  slide: {
    id: 'theme-sample', enterAt: 0, title: 'How sleep shapes memory', cues: [],
    bullets: [
      { at: 0, text: 'Sleep strengthens memories after learning.' },
      { at: 0, text: 'Deep sleep supports the facts we remember.', highlight: 'Deep sleep' },
      { at: 0, text: 'A steady night helps connect new ideas.' },
    ],
    illustration: { src: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/%3E', alt: '' },
  },
  bullets: [
    { at: 0, text: 'Sleep strengthens memories after learning.', progress: 1, highlightProgress: 1 },
    { at: 0, text: 'Deep sleep supports the facts we remember.', highlight: 'Deep sleep', progress: 1, highlightProgress: 1 },
    { at: 0, text: 'A steady night helps connect new ideas.', progress: 1, highlightProgress: 1 },
  ],
  laser: null, reveal: null, transition: null,
}

export function ThemeSample({ theme, className = '', slide }: { theme: Pick<ThemeSnapshot, 'id' | 'name' | 'tokens'>; className?: string; slide?: DeckSlide }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  const [fontsReady, setFontsReady] = useState(false)

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const measure = () => setScale(box.clientWidth / 1920)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    if (slide) {
      const deck: Deck = { id: `theme-sample-${theme.id}`, title: slide.title, theme: { id: theme.id, tokens: theme.tokens }, style: {}, slides: [slide] }
      scene.replaceChildren(renderDeckPage(deck, 0, { aspect: 'landscape' }, scene.ownerDocument))
    } else {
      renderSceneState(scene, sampleSlide, { id: theme.id, tokens: theme.tokens })
    }
    const fonts = scene.ownerDocument.fonts
    if (!fonts) { setFontsReady(true); return }
    const loads = ([
      ['at-weight-title', 'at-text-title', 'at-font-display'],
      ['at-weight-body', 'at-text-bullet', 'at-font-body'],
    ] as const).flatMap(keys => {
      const values = keys.map(key => theme.tokens[key])
      return values.every(Boolean) ? [fonts.load(values.join(' '))] : []
    })
    if (!loads.length) { setFontsReady(true); return }
    let cancelled = false
    setFontsReady(false)
    void Promise.all([...loads, fonts.ready]).then(() => { if (!cancelled) setFontsReady(true) })
    return () => { cancelled = true }
  }, [theme.id, theme.tokens, slide])

  return <div ref={boxRef} role="img" aria-label={`Sample slide in ${theme.name ?? 'theme'}`} className={`relative min-w-0 overflow-hidden rounded-lg border border-line ${className}`} style={{ aspectRatio: '16 / 9' }}>
    <div ref={sceneRef} aria-hidden="true" className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${scale})`, width: 1920, height: 1080 }} />
    {!fontsReady && <Skeleton className="absolute inset-0 rounded-lg" />}
  </div>
}

export function ThemeCard({ theme, illustrationStyleName, onOpen, onAction }: ThemeCardProps) {
  const [confirmation, setConfirmation] = useState<'delete' | 'restore-default' | null>(null)

  const items = [
    { label: 'Edit', onSelect: () => onAction('edit') },
    ...(!theme.isDefault ? [{ label: 'Set as default', onSelect: () => onAction('set-default') }] : []),
    { label: 'Duplicate', onSelect: () => onAction('duplicate') },
    ...(!theme.builtIn ? [
      { type: 'separator' as const },
      { label: 'Rename', onSelect: () => onAction('rename') },
      { label: 'Delete', danger: true, onSelect: () => setConfirmation('delete') },
    ] : theme.edited ? [
      { type: 'separator' as const },
      { label: 'Restore default', danger: true, onSelect: () => setConfirmation('restore-default') },
    ] : []),
  ]
  const meta = [theme.builtIn ? 'Built in' : 'Your theme', ...(theme.builtIn && theme.edited ? ['Edited'] : []), illustrationStyleName].join(' · ')
  const finishConfirmation = () => {
    if (confirmation) onAction(confirmation)
    setConfirmation(null)
  }

  return <>
    <article aria-label={theme.name} className="group relative min-w-0">
      <button type="button" aria-label={`Edit ${theme.name} theme`} onClick={onOpen} className="card-press block w-full min-w-0 rounded-2xl border border-line bg-surface-1 p-3 text-left outline-none transition-colors duration-hover-slow ease-standard fine-hover:border-line-strong fine-hover:bg-surface-2 focus-visible:focus-ring motion-reduce:transform-none">
        <ThemeSample theme={theme} />
        <div className="mt-3 flex min-w-0 items-center gap-2">
          <TruncatedText as="span" text={theme.name} className="min-w-0 flex-1 text-label font-semibold text-ink" />
          {theme.isDefault && <Badge>Default</Badge>}
        </div>
        <p className="m-0 mt-1 truncate text-meta text-ink-subtle">{meta}</p>
      </button>
      <div className="absolute right-5 top-5 z-1">
        <Menu label={`More options for ${theme.name}`} triggerIcon="more" triggerContext={theme.name} align="end" items={items} />
      </div>
    </article>
    <Dialog open={confirmation !== null} alert size="sm" title={confirmation === 'delete' ? `Delete ${theme.name}?` : `Restore ${theme.name}?`} onClose={() => setConfirmation(null)} footer={<><Button variant="ghost" onClick={() => setConfirmation(null)}>Cancel</Button><Button variant="danger" onClick={finishConfirmation}>{confirmation === 'delete' ? 'Delete' : 'Restore default'}</Button></>}>
      <p>{confirmation === 'delete' ? 'This theme will be deleted.' : 'This theme will return to its default settings.'}</p>
    </Dialog>
  </>
}




