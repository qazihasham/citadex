type SpinnerProps = { size?: number; label?: string }

export function Spinner({ size = 20, label = 'Loading' }: SpinnerProps) {
  return (
    <svg className="cx-spin" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" role="img" aria-label={label}>
      <circle cx="12" cy="12" r="8" opacity=".28" />
      <path d="M20 12a8 8 0 0 0-8-8" />
    </svg>
  )
}
