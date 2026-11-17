import { IconButton } from './IconButton'

export type Voice = { id: string; name: string; description: string }

type VoiceRowProps = {
  voice: Voice
  playing: boolean
  onTogglePreview: () => void
}

export function VoiceRow({ voice, playing, onTogglePreview }: VoiceRowProps) {
  return <div className="flex min-h-14 items-center gap-3 rounded-none py-2 pl-2 pr-4 transition-colors duration-fade-slow ease-citadex fine-hover:bg-hover motion-reduce:transition-none">
    <IconButton icon={playing ? 'stop' : 'play'} label={`${playing ? 'Stop' : 'Play'} preview of ${voice.name}`} className={playing ? 'bg-surface-3' : undefined} onClick={onTogglePreview} />
    <div className="min-w-0 flex-1">
      <p className="m-0 overflow-hidden text-ellipsis whitespace-nowrap text-label font-medium text-ink">{voice.name}</p>
      <p className={`m-0 overflow-hidden text-ellipsis whitespace-nowrap text-caption ${playing ? 'text-ink-muted' : 'text-ink-subtle'}`}>{playing ? 'Playing preview' : voice.description}</p>
    </div>
  </div>
}
