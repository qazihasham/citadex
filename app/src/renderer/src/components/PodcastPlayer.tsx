import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { Menu } from './Menu'
import { Slider } from './ui/slider'
import { Spinner } from './Spinner'

export type PodcastPlayerProps = { src: string; title: string; onTime?: (time: number) => void; seekTo?: { time: number; play?: boolean }; chapters?: { time: number; title: string }[]; format?: 'landscape' | 'portrait'; onChapter?: (index: number) => void; video?: boolean }
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3]
let rememberedSpeed = 1
const rememberSpeed = (speed: number) => { rememberedSpeed = speed }

export function PodcastPlayer({ src, title, onTime, seekTo, chapters = [], format = 'landscape', onChapter, video = false }: PodcastPlayerProps) {
  const audioRef = useRef<HTMLMediaElement>(null)
  const playerRef = useRef<HTMLElement>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(rememberedSpeed)
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null)
  const [fullScreen, setFullScreen] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const lastChapterRef = useRef(-1)
  const seekRef = useRef<HTMLDivElement>(null)
  const hoverLabelRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const hasMetadata = audio.readyState >= 1
    setDuration(hasMetadata ? audio.duration : 0)
    setReady(hasMetadata)
    setFailed(Boolean(audio.error))
  }, [src])

  const seek = useCallback((value: number) => {
    const target = Math.max(0, Math.min(duration, value))
    if (audioRef.current) audioRef.current.currentTime = target
    setTime(target)
    onTime?.(target)
  }, [duration, onTime])

  const changeSeekByKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!ready || failed) return
    const steps: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }
    if (event.key === 'Home' || event.key === 'End' || steps[event.key]) {
      event.preventDefault()
      seek(event.key === 'Home' ? 0 : event.key === 'End' ? duration : time + steps[event.key])
    }
  }

  const toggle = () => {
    const audio = audioRef.current
    if (!audio || !ready) return
    if (playing) { audio.pause(); setPlaying(false) }
    else {
      if (audio.ended) audio.currentTime = 0
      void audio.play()
      setPlaying(true)
    }
  }

  const changeSpeed = (next: number) => {
    rememberSpeed(next)
    setSpeed(next)
    if (audioRef.current) audioRef.current.playbackRate = next
  }

  const showHoverTime = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return
    const track = seekRef.current
    if (!track || duration <= 0) return
    const rect = track.getBoundingClientRect()
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left))
    setHover({ time: duration * (x / rect.width), x })
  }

  useLayoutEffect(() => {
    if (!hover || !seekRef.current || !hoverLabelRef.current) return
    const labelWidth = hoverLabelRef.current.getBoundingClientRect().width
    const trackWidth = seekRef.current.getBoundingClientRect().width
    setHover(current => {
      if (!current) return current
      const x = Math.max(labelWidth / 2, Math.min(trackWidth - labelWidth / 2, current.x))
      return current.x === x ? current : { ...current, x }
    })
  }, [hover])

  const accessibleTime = `${accessibleDuration(time)} of ${accessibleDuration(duration)}`
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !seekTo) return
    seek(seekTo.time)
    if (seekTo.play) {
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    }
  }, [seekTo, seek])

  useEffect(() => {
    const updateFullScreen = () => setFullScreen(document.fullscreenElement === playerRef.current)
    document.addEventListener('fullscreenchange', updateFullScreen)
    return () => document.removeEventListener('fullscreenchange', updateFullScreen)
  }, [])

  useEffect(() => {
    if (!video || !fullScreen || !playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !controlsVisible) return
    const idleToken = getComputedStyle(playerRef.current!).getPropertyValue('--dur-controls-idle').trim()
    const idleTime = Number.parseFloat(idleToken) * (idleToken.endsWith('ms') ? 1 : 1000)
    if (!Number.isFinite(idleTime) || idleTime <= 0) return
    const timeout = window.setTimeout(() => setControlsVisible(false), idleTime)
    return () => window.clearTimeout(timeout)
  }, [video, fullScreen, playing, controlsVisible])

  const toggleFullScreen = () => {
    if (!playerRef.current) return
    if (document.fullscreenElement) void document.exitFullscreen()
    else void playerRef.current.requestFullscreen?.()
  }
  const currentChapterIndex = chapters.reduce((index, chapter, chapterIndex) => chapter.time <= time ? chapterIndex : index, -1)
  const handlePlayerKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!video) return
    setControlsVisible(true)
    const target = event.target as HTMLElement
    const key = event.key.toLowerCase()
    if (target.getAttribute('role') === 'slider' && (key === 'arrowleft' || key === 'arrowright')) return
    if ([' ', 'k', 'f', 'arrowleft', 'arrowright', 'j', 'l'].includes(key) || (event.shiftKey && (key === 'n' || key === 'p'))) event.preventDefault()
    if (key === ' ' || key === 'k') toggle()
    else if (key === 'f') toggleFullScreen()
    else if (key === 'arrowleft') seek(time - 5)
    else if (key === 'arrowright') seek(time + 5)
    else if (key === 'j') seek(time - 10)
    else if (key === 'l') seek(time + 10)
    else if (event.shiftKey && key === 'n') seek(chapters[Math.min(chapters.length - 1, currentChapterIndex + 1)]?.time ?? time)
    else if (event.shiftKey && key === 'p') seek(chapters[Math.max(0, currentChapterIndex - 1)]?.time ?? time)
  }

  const hoverChapter = hover ? [...chapters].reverse().find(chapter => chapter.time <= hover.time) : undefined
  const handleTimeUpdate = (media: HTMLMediaElement) => {
    setTime(media.currentTime)
    onTime?.(media.currentTime)
    const chapterIndex = chapters.reduce((index, chapter, indexValue) => chapter.time <= media.currentTime ? indexValue : index, -1)
    if (video && playing && chapterIndex !== lastChapterRef.current) { lastChapterRef.current = chapterIndex; if (chapterIndex >= 0) onChapter?.(chapterIndex) }
  }
  const mediaEvents = {
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLMediaElement>) => { setDuration(event.currentTarget.duration); event.currentTarget.playbackRate = speed; setReady(true); setFailed(false) },
    onDurationChange: (event: React.SyntheticEvent<HTMLMediaElement>) => setDuration(event.currentTarget.duration || 0),
    onTimeUpdate: (event: React.SyntheticEvent<HTMLMediaElement>) => handleTimeUpdate(event.currentTarget),
    onPlay: () => setPlaying(true), onPause: () => setPlaying(false), onEnded: () => setPlaying(false),
    onError: () => { setFailed(true); setReady(false); setPlaying(false) },
  }
  return <section ref={playerRef} aria-label={`${video ? 'Video' : 'Podcast'} player: ${title}`} className={`flex flex-col gap-3 rounded-2xl border border-line bg-surface-1 p-4 compact:p-5 ${video && fullScreen ? 'video-player-fullscreen' : ''}`} onKeyDown={handlePlayerKeyDown} onPointerMove={() => setControlsVisible(true)}>
    {video ? <div className="video-player-picture" style={{ aspectRatio: '16 / 9', maxHeight: 'var(--video-max-h)', maxWidth: 'calc(var(--video-max-h) * 16 / 9)' }} onClick={toggle} onDoubleClick={event => { event.preventDefault(); toggleFullScreen() }}>
      <video ref={audioRef as React.RefObject<HTMLVideoElement>} aria-hidden="true" tabIndex={-1} src={src} preload="metadata" className={format === 'portrait' ? 'video-player-portrait' : 'video-player-landscape'} {...mediaEvents} />
      {!ready && !failed && <span className="video-player-loading"><Spinner label="Loading video" /></span>}
      {failed && <p className="video-player-error">Can't play this video.</p>}
    </div> : <audio ref={audioRef as React.RefObject<HTMLAudioElement>} src={src} preload="metadata" {...mediaEvents} />}
    {video && <h2 className="sr-only">{chapters[currentChapterIndex]?.title ?? title}</h2>}
    <div className={`flex min-w-0 flex-wrap items-center gap-3 ${video && fullScreen ? `video-player-controls${controlsVisible ? ' is-visible' : ' is-hidden'}` : ''}`}>
      <IconButton icon={playing ? 'pause' : 'play'} label={`${playing ? 'Pause' : 'Play'} ${title}`} variant="round" loading={!ready && !failed} loadingLabel={video ? 'Loading video' : 'Loading audio'} disabled={!ready || failed} onClick={toggle} />
      <div ref={seekRef} className={`podcast-seek${hover ? ' is-hovering' : ''}`} onPointerMove={showHoverTime} onPointerLeave={() => setHover(null)}>
        <Slider aria-label="Seek" aria-valuetext={accessibleTime} min={0} max={duration || 1} step={1} value={[time]} disabled={!ready || failed} onValueChange={values => seek(values[0] ?? 0)} onKeyDown={changeSeekByKeyboard} />
        {video && chapters.map((chapter, index) => <span key={`${chapter.time}-${index}`} aria-hidden="true" className="video-player-chapter-mark" style={{ left: `${duration ? chapter.time / duration * 100 : 0}%` }} />)}
        {hover && <span ref={hoverLabelRef} aria-hidden="true" className="podcast-seek-hover-time tooltip-surface tooltip-motion z-menu w-fit whitespace-nowrap tabular-nums" style={{ left: hover.x }}>{video && hoverChapter ? `${hoverChapter.title} · ${formatDuration(hover.time)}` : formatDuration(hover.time)}</span>}
      </div>
      <span className="podcast-player-time whitespace-nowrap text-meta tabular-nums text-ink-muted">{formatDuration(time)} / {formatDuration(duration)}</span>
      <Menu label="Playback speed" align="end" selection="single" trigger={<Button variant="ghost" size="sm" aria-label={`Playback speed ${speed}×. Change speed`} aria-haspopup="menu" className="tabular-nums">{speed}×</Button>} items={speeds.map(rate => ({ label: `${rate}×`, checked: rate === speed, onSelect: () => changeSpeed(rate) }))} />
      {video && <IconButton icon="fullscreen" label={fullScreen ? 'Exit full screen' : 'Full screen'} onClick={toggleFullScreen} />}
    </div>
    {failed && !video && <p className="m-0 text-caption text-ink-muted">Can't play this audio.</p>}
  </section>
}

function accessibleDuration(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const remaining = safe % 60
  const parts = [hours && `${hours} ${hours === 1 ? 'hour' : 'hours'}`, minutes && `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`, `${remaining} ${remaining === 1 ? 'second' : 'seconds'}`].filter(Boolean)
  return parts.join(' ')
}

export function formatDuration(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const remaining = safe % 60
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}` : `${minutes}:${String(remaining).padStart(2, '0')}`
}
