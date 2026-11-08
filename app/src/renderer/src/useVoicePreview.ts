import { useEffect, useRef, useState } from 'react'

export function useVoicePreview() {
  const audio = useRef<HTMLAudioElement | null>(null)
  const request = useRef(0)
  const [playing, setPlaying] = useState<string | null>(null)
  const [error, setError] = useState<string>()

  useEffect(() => {
    const player = new Audio()
    audio.current = player
    const reset = () => { request.current++; setPlaying(null) }
    const fail = () => {
      player.pause()
      reset()
      setError('Could not play the Voice preview. Try again.')
    }
    player.addEventListener('ended', reset)
    player.addEventListener('error', fail)
    return () => {
      player.removeEventListener('ended', reset)
      player.removeEventListener('error', fail)
      player.pause()
      player.src = ''
      audio.current = null
    }
  }, [])

  function stop() {
    request.current++
    audio.current?.pause()
    if (audio.current) audio.current.currentTime = 0
    setPlaying(null)
  }

  function toggle(id: string, previewUrl: string) {
    const player = audio.current
    if (!player) return
    const currentRequest = ++request.current
    player.pause()
    player.currentTime = 0
    if (playing === id) { setPlaying(null); return }
    player.src = previewUrl
    setPlaying(id)
    setError(undefined)
    void player.play().catch(() => {
      if (request.current !== currentRequest || audio.current !== player) return
      player.pause()
      setPlaying(null)
      setError('Could not play the Voice preview. Try again.')
    })
  }

  return { playing, toggle, stop, error }
}
