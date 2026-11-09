import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from './Button'
import { IconButton } from './IconButton'
import { Slider } from './ui/slider'

type PodcastPlayerProps = { src: string; title: string; onTime?: (time: number) => void; seekTo?: number }
const speeds = [1, 1.25, 1.5, 2, 0.75]
let rememberedSpeed = 1

export function PodcastPlayer({ src, title, onTime, seekTo }: PodcastPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(rememberedSpeed)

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

  const nextSpeed = () => {
    const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length]
    rememberedSpeed = next
    setSpeed(next)
    if (audioRef.current) audioRef.current.playbackRate = next
  }

  const accessibleTime = `${accessibleDuration(time)} of ${accessibleDuration(duration)}`
  useEffect(() => {
    if (audioRef.current && seekTo != null && Math.abs(audioRef.current.currentTime - seekTo) > 0.5) seek(seekTo)
  }, [seekTo, seek])

  return <section aria-label={`Podcast player: ${title}`} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface-1 p-4 compact:p-5">
    <audio ref={audioRef} src={src} preload="metadata" onLoadedMetadata={event => { setDuration(event.currentTarget.duration); setReady(true); setFailed(false) }} onDurationChange={event => setDuration(event.currentTarget.duration || 0)} onTimeUpdate={event => { setTime(event.currentTarget.currentTime); onTime?.(event.currentTarget.currentTime) }} onEnded={() => setPlaying(false)} onError={() => { setFailed(true); setReady(false); setPlaying(false) }} />
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <IconButton icon={playing ? 'pause' : 'play'} label={`${playing ? 'Pause' : 'Play'} ${title}`} variant="round" loading={!ready && !failed} disabled={!ready || failed} onClick={toggle} />
      <Slider aria-label="Seek" aria-valuetext={accessibleTime} min={0} max={duration || 1} step={1} value={[time]} disabled={!ready || failed} onValueChange={values => seek(values[0] ?? 0)} onKeyDown={changeSeekByKeyboard} className="flex-1" />
      <span className="podcast-player-time whitespace-nowrap text-meta tabular-nums text-ink-muted">{formatDuration(time)} / {formatDuration(duration)}</span>
      <Button variant="ghost" size="sm" aria-label={`Playback speed ${speed}×. Change speed`} className="tabular-nums" onClick={nextSpeed}>{speed}×</Button>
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
