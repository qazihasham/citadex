export function getFloatEdgeCollisionPadding(): number {
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--float-edge'))
  return Number.isFinite(value) ? value : 0
}
