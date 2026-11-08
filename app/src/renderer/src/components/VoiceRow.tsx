import { IconButton } from './IconButton'

export type Voice = { id: string; name: string; description: string }

type VoiceRowProps = {
  voice: Voice
  playing: boolean
  onTogglePreview: () => void
}

export function VoiceRow({ voice, playing, onTogglePreview }: VoiceRowProps) {
  return <div className="cx-voice">
    <IconButton icon={playing ? 'stop' : 'play'} label={`${playing ? 'Stop' : 'Play'} preview of ${voice.name}`} className={playing ? 'cx-voice__preview--playing' : undefined} onClick={onTogglePreview} />
    <div className="cx-voice__body">
      <p className="cx-voice__t">{voice.name}</p>
      <p className={`cx-voice__m${playing ? ' is-playing' : ''}`}>{playing ? 'Playing preview' : voice.description}</p>
    </div>
  </div>
}
