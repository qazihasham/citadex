export function canUseLocalFonts(requestingUrl: string, rendererOrigin: string, isPackaged: boolean, packagedPageUrl?: string): boolean {
  return canUseRendererPermission('local-fonts', requestingUrl, rendererOrigin, isPackaged, packagedPageUrl)
}

export function canUseRendererPermission(permission: string, requestingUrl: string, rendererOrigin: string, isPackaged: boolean, packagedPageUrl?: string): boolean {
  if (!['local-fonts', 'fullscreen'].includes(permission)) return false
  if (isPackaged) return Boolean(packagedPageUrl && requestingUrl === packagedPageUrl)
  if (!rendererOrigin || rendererOrigin === 'null') return false
  try {
    const requesting = new URL(requestingUrl)
    const renderer = new URL(rendererOrigin)
    return requesting.origin === renderer.origin && ['localhost', '127.0.0.1', '[::1]'].includes(renderer.hostname)
  } catch {
    return false
  }
}
