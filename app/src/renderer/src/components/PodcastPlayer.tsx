import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { Kbd } from './Kbd'
import { Menu } from './Menu'
import { Tooltip } from './Tooltip'
import { Slider } from './ui/slider'
import { Spinner } from './Spinner'

export type PodcastPlayerProps = { src: string; title: string; onTime?: (time: number) => void; seekTo?: { time: number; play?: boolean }; chapters?: { time: number; title: string }[]; format?: 'landscape' | 'portrait'; onChapter?: (index: number) => void; video?: boolean; transcriptShown?: boolean; onTranscriptToggle?: (shown: boolean) => void }
const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]
const speedSetting = 'player.speed'
const volumeSetting = 'player.volume'
const transcriptSetting = 'player.transcriptShown'

export function PodcastPlayer({ src, title, onTime, seekTo, chapters = [], format = 'landscape', onChapter, video = false, transcriptShown: transcriptProp, onTranscriptToggle }: PodcastPlayerProps) {
  const audioRef = useRef<HTMLMediaElement>(null)
  const playerRef = useRef<HTMLElement>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [transcriptShown, setTranscriptShown] = useState(true)
  const [preferencesLoaded, setPreferencesLoaded] = useState(false)
  const [volumeHovered, setVolumeHovered] = useState(false)
  const [keyboardReadout, setKeyboardReadout] = useState<{ control: 'volume' | 'speed'; value: string } | null>(null)
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null)
  const [fullScreen, setFullScreen] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const lastChapterRef = useRef(-1)
  const seekRef = useRef<HTMLDivElement>(null)
  const hoverLabelRef = useRef<HTMLSpanElement>(null)
  const readoutTimeoutRef = useRef<number | undefined>(undefined)
  // A new file for the same video (the other format) loads from its start: remember where the owner was and whether it was playing.
  const timeRef = useRef(0)
  const playingRef = useRef(false)
  const previousSrc = useRef(src)
  const resume = useRef<{ time: number; play: boolean } | null>(null)
  useEffect(() => { timeRef.current = time; playingRef.current = playing }, [time, playing])

  useEffect(() => () => { if (readoutTimeoutRef.current != null) window.clearTimeout(readoutTimeoutRef.current) }, [])

  const showKeyboardReadout = (control: 'volume' | 'speed', value: string) => {
    setKeyboardReadout({ control, value })
    if (readoutTimeoutRef.current != null) window.clearTimeout(readoutTimeoutRef.current)
    const idleToken = playerRef.current ? getComputedStyle(playerRef.current).getPropertyValue('--dur-controls-idle').trim() : ''
    const idleTime = Number.parseFloat(idleToken) * (idleToken.endsWith('ms') ? 1 : 1000)
    if (Number.isFinite(idleTime) && idleTime > 0) readoutTimeoutRef.current = window.setTimeout(() => setKeyboardReadout(null), idleTime)
  }

  useEffect(() => {
    let active = true
    void Promise.all([
      window.citadex?.settings?.get(speedSetting) ?? Promise.resolve(null),
      window.citadex?.settings?.get(volumeSetting) ?? Promise.resolve(null),
      window.citadex?.settings?.get(transcriptSetting) ?? Promise.resolve(null),
    ]).then(([savedSpeed, savedVolume, savedTranscript]) => {
      if (!active) return
      const nextSpeed = Number(savedSpeed)
      const nextVolume = savedVolume == null || savedVolume === '' ? Number.NaN : Number(savedVolume)
      if (speeds.includes(nextSpeed)) setSpeed(nextSpeed)
      if (Number.isFinite(nextVolume)) setVolume(Math.max(0, Math.min(1, nextVolume)))
      const shown = savedTranscript !== 'false'
      setTranscriptShown(shown)
      onTranscriptToggle?.(shown)
      setPreferencesLoaded(true)
    }).catch(() => { if (active) setPreferencesLoaded(true) })
    return () => { active = false }
  }, [onTranscriptToggle])

  useEffect(() => { if (preferencesLoaded) void window.citadex?.settings?.set(speedSetting, String(speed)) }, [preferencesLoaded, speed])
  useEffect(() => { if (preferencesLoaded) void window.citadex?.settings?.set(volumeSetting, String(volume)) }, [preferencesLoaded, volume])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const hasMetadata = audio.readyState >= 1
    setDuration(hasMetadata ? audio.duration : 0)
    setReady(hasMetadata)
    setFailed(Boolean(audio.error))
    if (previousSrc.current !== src) {
      resume.current = timeRef.current > 0 ? { time: timeRef.current, play: playingRef.current } : null
      previousSrc.current = src
    }
  }, [src])

  const seek = useCallback((value: number) => {
    const target = Math.max(0, Math.min(duration, value))
    if (audioRef.current) audioRef.current.currentTime = target
    setTime(target)
    onTime?.(target)
  }, [duration, onTime])

  const changeSeekByKeyboard = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!ready || failed) return
    const steps: Record<string, number> = { ArrowLeft: -10, ArrowRight: 10, PageDown: -30, PageUp: 30 }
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

  const changeSpeed = (next: number, fromKeyboard = false) => {
    setSpeed(next)
    if (audioRef.current) audioRef.current.playbackRate = next
    if (fromKeyboard) showKeyboardReadout('speed', `${next}×`)
  }

  const changeVolume = (next: number, fromKeyboard = false) => {
    const bounded = Math.max(0, Math.min(1, next))
    setVolume(bounded)
    if (audioRef.current) audioRef.current.volume = bounded
    if (bounded > 0) setMuted(false)
    if (fromKeyboard && bounded !== volume) showKeyboardReadout('volume', `Volume ${Math.round(bounded * 100)}%`)
  }
  const toggleMute = () => setMuted(current => !current)
  useEffect(() => { if (audioRef.current) audioRef.current.muted = muted }, [muted])
  useEffect(() => { if (audioRef.current) { audioRef.current.playbackRate = speed; audioRef.current.volume = volume } }, [speed, volume])
  const toggleTranscript = () => {
    const shown = !(transcriptProp ?? transcriptShown)
    setTranscriptShown(shown)
    void window.citadex?.settings?.set(transcriptSetting, String(shown))
    onTranscriptToggle?.(shown)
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
  const handlePlayerKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    const scope = playerRef.current?.closest('[data-player-shortcut-scope]') ?? playerRef.current
    if (!scope?.contains(target) || event.ctrlKey || event.altKey || event.metaKey) return
    if (target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')) return
    if (document.querySelector('[role="menu"], [role="dialog"]')) return
    const key = event.key.toLowerCase()
    const slider = target.closest('[role="slider"]')
    if (slider && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'home', 'end', 'pageup', 'pagedown'].includes(key)) return
    if (target.closest('button') && [' ', 'enter'].includes(key)) return
    let handled = true
    if (key === ' ' || key === 'k') toggle()
    else if (key === 'arrowleft' || key === 'j') seek(time - 10)
    else if (key === 'arrowright' || key === 'l') seek(time + 10)
    else if (key === 'arrowup') changeVolume(volume + 0.05, true)
    else if (key === 'arrowdown') changeVolume(volume - 0.05, true)
    else if (key === 'm') toggleMute()
    else if (key === 'home' || key === '0') seek(0)
    else if (key === 'end') seek(duration)
    else if (key === 't') toggleTranscript()
    else if (event.shiftKey && (key === '.' || key === ',')) {
      const nextIndex = speeds.indexOf(speed) + (key === '.' ? 1 : -1)
      const nextSpeed = speeds[Math.max(0, Math.min(speeds.length - 1, nextIndex))]
      if (nextSpeed !== speed) changeSpeed(nextSpeed, true)
    } else if (/^[1-9]$/.test(key)) seek(duration * Number(key) / 10)
    else if (video && key === 'f') toggleFullScreen()
    else if (video && key === 'escape' && document.fullscreenElement) void document.exitFullscreen()
    else if (video && event.shiftKey && key === 'n') seek(chapters[Math.min(chapters.length - 1, currentChapterIndex + 1)]?.time ?? time)
    else if (video && event.shiftKey && key === 'p') seek(chapters[Math.max(0, currentChapterIndex - 1)]?.time ?? time)
    else handled = false
    if (handled) { event.preventDefault(); setControlsVisible(true) }
  }
  useEffect(() => {
    window.addEventListener('keydown', handlePlayerKeyDown)
    return () => window.removeEventListener('keydown', handlePlayerKeyDown)
  })

  const hoverChapter = hover ? [...chapters].reverse().find(chapter => chapter.time <= hover.time) : undefined
  const handleTimeUpdate = (media: HTMLMediaElement) => {
    setTime(media.currentTime)
    onTime?.(media.currentTime)
    const chapterIndex = chapters.reduce((index, chapter, indexValue) => chapter.time <= media.currentTime ? indexValue : index, -1)
    if (video && playing && chapterIndex !== lastChapterRef.current) { lastChapterRef.current = chapterIndex; if (chapterIndex >= 0) onChapter?.(chapterIndex) }
  }
  const mediaEvents = {
    onLoadedMetadata: (event: React.SyntheticEvent<HTMLMediaElement>) => {
      const media = event.currentTarget
      setDuration(media.duration)
      media.playbackRate = speed
      setReady(true)
      setFailed(false)
      if (resume.current) {
        const { time: resumeAt, play } = resume.current
        resume.current = null
        const target = Math.min(resumeAt, media.duration)
        media.currentTime = target
        setTime(target)
        onTime?.(target)
        if (play) void media.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
      }
    },
    onDurationChange: (event: React.SyntheticEvent<HTMLMediaElement>) => setDuration(event.currentTarget.duration || 0),
    onTimeUpdate: (event: React.SyntheticEvent<HTMLMediaElement>) => handleTimeUpdate(event.currentTarget),
    onPlay: () => setPlaying(true), onPause: () => setPlaying(false), onEnded: () => setPlaying(false),
    onError: () => { setFailed(true); setReady(false); setPlaying(false) },
  }
  return <section ref={playerRef} aria-label={`${video ? 'Video' : 'Podcast'} player: ${title}`} className={`flex flex-col gap-3 rounded-2xl border border-line bg-surface-1 p-4 compact:p-5 ${video && fullScreen ? 'video-player-fullscreen' : ''}`} onPointerMove={() => setControlsVisible(true)}>
    {video ? <div className="video-player-picture" style={{ aspectRatio: '16 / 9', maxHeight: 'var(--video-max-h)', maxWidth: 'calc(var(--video-max-h) * 16 / 9)' }} onClick={toggle} onDoubleClick={event => { event.preventDefault(); toggleFullScreen() }}>
      <video ref={audioRef as React.RefObject<HTMLVideoElement>} aria-hidden="true" tabIndex={-1} src={src} preload="metadata" className={format === 'portrait' ? 'video-player-portrait' : 'video-player-landscape'} {...mediaEvents} />
      {!ready && !failed && <span className="video-player-loading"><Spinner label="Loading video" /></span>}
      {failed && <p className="video-player-error">Can't play this video.</p>}
    </div> : <audio ref={audioRef as React.RefObject<HTMLAudioElement>} src={src} preload="metadata" {...mediaEvents} />}
    {video && <h2 className="sr-only">{chapters[currentChapterIndex]?.title ?? title}</h2>}
    <div className={`flex min-w-0 flex-wrap items-center gap-3 ${video && fullScreen ? `video-player-controls${controlsVisible ? ' is-visible' : ' is-hidden'}` : ''}`}>
      <span className="max-panel-stack:hidden"><IconButton icon="skip-start" label="Back to start" shortcut="Home / 0" aria-keyshortcuts="Home 0" onClick={() => seek(0)} /></span>
      <IconButton icon="back-10" label="Back 10 seconds" shortcut={String.fromCharCode(0x2190) + ' / J'} aria-keyshortcuts="ArrowLeft J" onClick={() => seek(time - 10)} />
      <IconButton icon={playing ? 'pause' : 'play'} label={`${playing ? 'Pause' : 'Play'} ${title}`} shortcut="Space / K" variant="round" aria-keyshortcuts="Space K" loading={!ready && !failed} loadingLabel={video ? 'Loading video' : 'Loading audio'} disabled={!ready || failed} onClick={toggle} />
      <IconButton icon="forward-10" label="Forward 10 seconds" shortcut={String.fromCharCode(0x2192) + ' / L'} aria-keyshortcuts="ArrowRight L" onClick={() => seek(time + 10)} />
      <div ref={seekRef} className={`podcast-seek${hover ? ' is-hovering' : ''}`} onPointerMove={showHoverTime} onPointerLeave={() => setHover(null)}>
        <Slider aria-label="Seek" aria-keyshortcuts="ArrowLeft ArrowRight PageDown PageUp Home End 0 1 2 3 4 5 6 7 8 9" aria-valuetext={accessibleTime} min={0} max={duration || 1} step={1} value={[time]} disabled={!ready || failed} onValueChange={values => seek(values[0] ?? 0)} onKeyDown={changeSeekByKeyboard} />
        {video && chapters.map((chapter, index) => <span key={`${chapter.time}-${index}`} aria-hidden="true" className="video-player-chapter-mark" style={{ left: `${duration ? chapter.time / duration * 100 : 0}%` }} />)}
        {hover && <span ref={hoverLabelRef} aria-hidden="true" className="podcast-seek-hover-time tooltip-surface tooltip-motion z-menu w-fit whitespace-nowrap tabular-nums" style={{ left: hover.x }}>{video && hoverChapter ? `${hoverChapter.title} \u00b7 ${formatDuration(hover.time)}` : formatDuration(hover.time)}</span>}
      </div>
      <span className="podcast-player-time whitespace-nowrap text-meta tabular-nums text-ink-muted">{formatDuration(time)} / {formatDuration(duration)}</span>
      <div className="relative flex items-center" onPointerEnter={() => setVolumeHovered(true)} onPointerLeave={() => setVolumeHovered(false)} onFocus={() => setVolumeHovered(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setVolumeHovered(false) }}>
        <IconButton icon={muted || volume === 0 ? 'volume-mute' : volume <= 0.5 ? 'volume-low' : 'volume'} label={muted ? 'Unmute' : 'Mute'} shortcut="M" aria-keyshortcuts="M" onClick={toggleMute} />
        <div className={`max-panel-stack:hidden podcast-player-volume-slider${volumeHovered ? ' is-visible' : ''}`}><Slider aria-label="Volume" aria-keyshortcuts="ArrowUp ArrowDown" aria-valuetext={`${Math.round(volume * 100)}%`} min={0} max={1} step={0.05} value={[volume]} className="w-player-volume" onValueChange={values => changeVolume(values[0] ?? volume)} /></div>
        {keyboardReadout?.control === 'volume' && <span aria-live="polite" aria-atomic="true" className="absolute bottom-full left-1/2 z-menu w-fit -translate-x-1/2 whitespace-nowrap tooltip-surface tooltip-motion">{keyboardReadout.value}</span>}
      </div>
      <span className="max-panel-stack:hidden relative"><Tooltip label={<span className="inline-flex items-center gap-1">Playback speed <Kbd>Shift+.</Kbd> / <Kbd>Shift+,</Kbd></span>}><span><Menu label="Playback speed" align="end" selection="single" trigger={<Button variant="ghost" size="sm" aria-label={`Playback speed ${speed}×. Change speed`} aria-haspopup="menu" aria-keyshortcuts="Shift+. Shift+," className="tabular-nums">{speed}×</Button>} items={speeds.map(rate => ({ label: `${rate}×`, checked: rate === speed, onSelect: () => changeSpeed(rate) }))} /></span></Tooltip>{keyboardReadout?.control === 'speed' && <span aria-live="polite" aria-atomic="true" className="absolute bottom-full left-1/2 z-menu w-fit -translate-x-1/2 whitespace-nowrap tooltip-surface tooltip-motion">{keyboardReadout.value}</span>}</span>
      <span className="max-panel-stack:hidden"><IconButton icon="transcript" label={transcriptProp ?? transcriptShown ? 'Hide transcript' : 'Show transcript'} pressed={transcriptProp ?? transcriptShown} aria-keyshortcuts="T" shortcut="T" onClick={toggleTranscript} /></span>
      <span className="panel-stack:hidden"><Menu label="More player controls" triggerIcon="more" align="end" items={[
        { label: 'Back to start', onSelect: () => seek(0) },
        { type: 'submenu', label: `Speed · ${speed}×`, items: speeds.map(rate => ({ label: `${rate}×`, checked: rate === speed, onSelect: () => changeSpeed(rate) })) },
        { label: transcriptProp ?? transcriptShown ? 'Hide transcript' : 'Show transcript', checked: transcriptProp ?? transcriptShown, onSelect: toggleTranscript },
      ]} /></span>
      {video && <IconButton icon={fullScreen ? 'fullscreen-exit' : 'fullscreen'} label={fullScreen ? 'Exit full screen' : 'Full screen'} shortcut="F / Esc" aria-keyshortcuts="F Escape" onClick={toggleFullScreen} />}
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
