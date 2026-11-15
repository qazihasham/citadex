import { PodcastPlayer, type PodcastPlayerProps } from './PodcastPlayer'

export type VideoChapter = { time: number; title: string }
export type VideoPlayerProps = Omit<PodcastPlayerProps, 'video' | 'chapters' | 'format' | 'onChapter'> & {
  chapters: VideoChapter[]
  format: 'landscape' | 'portrait'
  onChapter?: (index: number) => void
}

export function VideoPlayer(props: VideoPlayerProps) {
  return <PodcastPlayer {...props} video />
}
