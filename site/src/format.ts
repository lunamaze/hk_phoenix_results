export function formatNumber(n: number): string {
  const value = Math.abs(n) < 0.005 ? 0 : n
  const fixed = value.toFixed(2)
  if (fixed.endsWith('.00')) return fixed.slice(0, -3)
  if (fixed.endsWith('0')) return fixed.slice(0, -1)
  return fixed
}

export function formatSigned(n: number): string {
  const value = Math.abs(n) < 0.005 ? 0 : n
  const text = formatNumber(value)
  return value > 0 ? `+${text}` : text
}

export function formatHongKongTime(iso?: string): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const map: Record<string, string> = {}
  for (const part of parts) map[part.type] = part.value
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}`
}
