export const ICON_NAMES = ['plus', 'close', 'check', 'chevron-down', 'chevron-right', 'more', 'play', 'pause', 'stop', 'add', 'edit', 'trash', 'panel-left', 'panel-right', 'alert-triangle', 'x-circle', 'settings', 'arrow-left'] as const
export type IconName = typeof ICON_NAMES[number]

const paths: Record<IconName, string[]> = {
  settings: ['M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0', 'M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6'],
  'arrow-left': ['M19 12H5M11 6l-6 6 6 6'],
  plus: ['M12 5v14M5 12h14'], close: ['M6 6l12 12M18 6L6 18'], check: ['M5 12.5l4.5 4.5L19 7.5'],
  'chevron-down': ['M7 10l5 5 5-5'], 'chevron-right': ['M10 7l5 5-5 5'], more: ['M12 5.5v.01M12 12v.01M12 18.5v.01'],
  play: ['M8 5.5v13l10.5-6.5z'], pause: ['M8 5v14M16 5v14'], stop: ['R7 7 10 10 2'], add: ['M12 5v14M5 12h14'], edit: ['M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3'],
  trash: ['M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13'], 'panel-left': ['R3.5 4.5 17 15 3', 'M9.5 4.5v15'], 'panel-right': ['R3.5 4.5 17 15 3', 'M14.5 4.5v15'],
  'alert-triangle': ['M12 4l9 15.5H3z', 'M12 10v4M12 17v.01'], 'x-circle': ['C12 12 8.5', 'M9 9l6 6M15 9l-6 6'],
}

type IconProps = { name: IconName; size?: number; label?: string; strokeWidth?: number; className?: string }

export function Icon({ name, size = 20, label, strokeWidth, className }: IconProps) {
  return (
    <svg className={['cx-ic', className].filter(Boolean).join(' ')} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth ?? (name === 'more' ? 3.2 : size <= 16 ? 1.9 : 1.7)} strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {paths[name].map((segment, index) => {
        if (segment[0] === 'R') {
          const [x, y, width, height, radius = 0] = segment.slice(1).trim().split(/\s+/).map(Number)
          return <rect key={index} x={x} y={y} width={width} height={height} rx={radius} />
        }
        return <path key={index} d={segment} />
      })}
    </svg>
  )
}
