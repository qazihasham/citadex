import * as React from 'react'
import { Slider as SliderPrimitive } from 'radix-ui'
import { cn } from '../../lib/utils'

function Slider({ className, defaultValue, value, min = 0, max = 100, 'aria-label': ariaLabel, 'aria-valuetext': ariaValueText, 'aria-keyshortcuts': ariaKeyShortcuts, ...props }: React.ComponentProps<typeof SliderPrimitive.Root>) {
  const values = React.useMemo(() => Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : [min], [value, defaultValue, min])
  return <SliderPrimitive.Root data-slot="slider" defaultValue={defaultValue} value={value} min={min} max={max} className={cn('relative flex min-h-11 w-full touch-none items-center select-none', className)} {...props}>
    <SliderPrimitive.Track data-slot="slider-track" className="relative h-1 w-full grow overflow-hidden rounded-pill bg-surface-4">
      <SliderPrimitive.Range data-slot="slider-range" className="absolute h-full bg-accent" />
    </SliderPrimitive.Track>
    {values.map((_, index) => <SliderPrimitive.Thumb aria-label={ariaLabel} aria-valuetext={ariaValueText} aria-keyshortcuts={ariaKeyShortcuts} data-slot="slider-thumb" key={index} className="block size-4 shrink-0 rounded-pill bg-ink outline-none transition-all duration-press fine-hover:size-5 focus-visible:focus-ring motion-reduce:transition-none" />)}
  </SliderPrimitive.Root>
}

export { Slider }
