import { useId, type ReactNode } from 'react'
import { SwitchPrimitiveRoot } from './ui/switch'

type SwitchProps = {
  children?: ReactNode
  label?: string
  description?: string
  checked?: boolean
  defaultChecked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  ariaLabel?: string
}

export function Switch({ children, label, description, checked, defaultChecked, onChange, disabled, ariaLabel }: SwitchProps) {
  const id = useId()
  const visibleLabel = label ?? children

  if (!visibleLabel) {
    return <SwitchPrimitiveRoot aria-label={ariaLabel} checked={checked} defaultChecked={defaultChecked} disabled={disabled} onCheckedChange={onChange} className="h-7" />
  }

  return <div className="flex w-full items-center justify-between gap-6">
    <div className="min-w-0">
      <p id={id} className="m-0 text-body text-ink">{visibleLabel}</p>
      {description && <p id={`${id}-description`} className="m-0 mt-1 text-meta text-ink-muted">{description}</p>}
    </div>
    <SwitchPrimitiveRoot aria-labelledby={id} aria-describedby={description ? `${id}-description` : undefined} checked={checked} defaultChecked={defaultChecked} disabled={disabled} onCheckedChange={onChange} className="h-7" />
  </div>
}
