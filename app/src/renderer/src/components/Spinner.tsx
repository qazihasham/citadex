import { Icon } from './Icon'

type SpinnerProps = { size?: number; label?: string }

export function Spinner({ size = 20, label = 'Loading' }: SpinnerProps) {
  return <Icon name="loader" className="animate-spin-720 motion-reduce:animate-none" size={size as 16 | 18 | 20 | 24} label={label} />
}
