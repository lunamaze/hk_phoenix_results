export const BASE_PATH = import.meta.env.BASE_URL
const BASE_NO_SLASH = BASE_PATH.replace(/\/+$/, '')

export type Route = { kind: 'home' } | { kind: 'player'; name: string }

export function parseRoute(pathname: string): Route {
  const prefix = `${BASE_NO_SLASH}/players/`
  if (pathname.startsWith(prefix)) {
    const raw = pathname.slice(prefix.length).replace(/\/+$/, '')
    if (raw) {
      try {
        return { kind: 'player', name: decodeURIComponent(raw) }
      } catch {
        return { kind: 'player', name: raw }
      }
    }
  }
  return { kind: 'home' }
}

export function playerPath(name: string): string {
  return `${BASE_PATH}players/${encodeURIComponent(name)}`
}

export function homePath(): string {
  return BASE_PATH
}

export function navigate(to: string): void {
  if (window.location.pathname !== to) window.history.pushState(null, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo(0, 0)
}
