import { useRef, useState } from 'react'
import type { HTMLAttributes } from 'react'
import { Tooltip } from './Tooltip'

type TruncatedTextProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  text: string
  lines?: 1 | 2
  as?: 'span' | 'h3'
}

export function TruncatedText({ text, lines = 1, as = 'span', className, onPointerEnter, onFocus, ...props }: TruncatedTextProps) {
  const elementRef = useRef<HTMLElement>(null)
  const isCutRef = useRef(false)
  const [openFor, setOpenFor] = useState<{ text: string; lines: number } | null>(null)
  const open = openFor?.text === text && openFor.lines === lines

  const measure = () => {
    const element = elementRef.current
    if (!element) return false
    return lines === 1
      ? element.scrollWidth > element.clientWidth
      : element.scrollHeight > element.clientHeight
  }

  const checkTruncation = () => {
    isCutRef.current = measure()
  }

  const Content = as

  return <Tooltip label={text} open={open} onOpenChange={(nextOpen) => setOpenFor(nextOpen && isCutRef.current ? { text, lines } : null)}>
    <Content
      {...props}
      ref={(element) => { elementRef.current = element }}
      className={[lines === 1 ? 'truncate' : 'line-clamp-2', 'wrap-anywhere', 'pointer-events-auto', className].filter(Boolean).join(' ')}
      onPointerEnter={(event) => { checkTruncation(); onPointerEnter?.(event) }}
      onFocus={(event) => { checkTruncation(); onFocus?.(event) }}
    >{text}</Content>
  </Tooltip>
}
