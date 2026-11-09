import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { Badge } from './Badge'
import { Icon } from './Icon'
import { Progress } from './Progress'

type DropzoneProps = {
  onFiles: (files: File[]) => void
  title?: string
  hint?: string
  accept?: string
  multiple?: boolean
  files?: File[]
  maxFiles?: number
  className?: string
}

function matchesAccept(file: File, accept?: string) {
  if (!accept?.trim()) return true
  return accept.split(',').some(rawToken => {
    const token = rawToken.trim().toLowerCase()
    if (!token) return false
    if (token.startsWith('.')) return file.name.toLowerCase().endsWith(token)
    if (token.endsWith('/*')) return file.type.toLowerCase().startsWith(token.slice(0, -1))
    return file.type.toLowerCase() === token
  })
}

export function Dropzone({ onFiles, title = 'Drag and drop your files, or click to browse', hint, accept, multiple = true, files = [], maxFiles, className }: DropzoneProps) {
  const [isOver, setIsOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const remaining = maxFiles == null ? undefined : Math.max(0, maxFiles - files.length)

  function emit(fileList: FileList | File[]) {
    const accepted = Array.from(fileList).filter(file => matchesAccept(file, accept))
    onFiles(accepted.slice(0, remaining ?? accepted.length))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      inputRef.current?.click()
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsOver(false)
    if (event.dataTransfer?.files) emit(event.dataTransfer.files)
  }

  return <div className="flex w-full flex-col gap-3">
    <div role="button" tabIndex={0} aria-label={title} onClick={() => inputRef.current?.click()} onKeyDown={handleKeyDown} onDragOver={event => { event.preventDefault(); setIsOver(true) }} onDragLeave={() => setIsOver(false)} onDrop={handleDrop} className={`relative flex min-h-40 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-6 text-center text-body text-ink-muted transition-colors duration-200 hover:border-accent focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${isOver ? 'border-accent bg-focus-halo' : 'border-line-focus'} motion-reduce:transition-none ${className ?? ''}`}>
      <input ref={inputRef} type="file" aria-label="Choose files" accept={accept} multiple={multiple} tabIndex={-1} className="sr-only" onChange={event => { if (event.currentTarget.files) emit(event.currentTarget.files); event.currentTarget.value = '' }} />
      <span className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink"><Icon name="upload" /></span>
      <span>{isOver ? 'Drop to add these files' : title}</span>
      {hint && <span className="text-caption text-ink-subtle">{hint}</span>}
    </div>
    {files.length > 0 && <div className="flex flex-wrap gap-2" aria-label="Added files">{files.map(file => <Badge key={`${file.name}-${file.size}-${file.lastModified}`}>{file.name}</Badge>)}</div>}
    {maxFiles != null && <Progress value={remaining} max={maxFiles > 0 ? maxFiles : 1} label="Files remaining" />}
  </div>
}
