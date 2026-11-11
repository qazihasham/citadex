import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { Menu } from './Menu'
import { Slider } from './ui/slider'

type PodcastPlayerProps = { src: string; title: string; onTime?: (time: number) => void; seekTo?: { time: number; play?: boolean } }
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3]
let rememberedSpeed = 1
const rememberSpeed = (speed: number) => { rememberedSpeed = speed }

export function PodcastPlayer({ src, title, onTime, seekTo }: PodcastPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(rememberedSpeed)
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null)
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

  return <section aria-label={`Podcast player: ${title}`} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface-1 p-4 compact:p-5">
    <audio ref={audioRef} src={src} preload="metadata" onLoadedMetadata={event => { setDuration(event.currentTarget.duration); event.currentTarget.playbackRate = speed; setReady(true); setFailed(false) }} onDurationChange={event => setDuration(event.currentTarget.duration || 0)} onTimeUpdate={event => { setTime(event.currentTarget.currentTime); onTime?.(event.currentTarget.currentTime) }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => { setFailed(true); setReady(false); setPlaying(false) }} />
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <IconButton icon={playing ? 'pause' : 'play'} label={`${playing ? 'Pause' : 'Play'} ${title}`} variant="round" loading={!ready && !failed} disabled={!ready || failed} onClick={toggle} />
      <div ref={seekRef} className={`podcast-seek${hover ? ' is-hovering' : ''}`} onPointerMove={showHoverTime} onPointerLeave={() => setHover(null)}>
        <Slider aria-label="Seek" aria-valuetext={accessibleTime} min={0} max={duration || 1} step={1} value={[time]} disabled={!ready || failed} onValueChange={values => seek(values[0] ?? 0)} onKeyDown={changeSeekByKeyboard} />
        {hover && <span ref={hoverLabelRef} aria-hidden="true" className="podcast-seek-hover-time tooltip-surface tooltip-motion z-menu w-fit whitespace-nowrap tabular-nums" style={{ left: hover.x }}>{formatDuration(hover.time)}</span>}
      </div>
      <span className="podcast-player-time whitespace-nowrap text-meta tabular-nums text-ink-muted">{formatDuration(time)} / {formatDuration(duration)}</span>
      <Menu label="Playback speed" align="end" selection="single" trigger={<Button variant="ghost" size="sm" aria-label={`Playback speed ${speed}×. Change speed`} aria-haspopup="menu" className="tabular-nums">{speed}×</Button>} items={speeds.map(rate => ({ label: `${rate}×`, checked: rate === speed, onSelect: () => changeSpeed(rate) }))} />
    </div>
    {failed && <p className="m-0 text-caption text-ink-muted">Can't play this audio.</p>}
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
