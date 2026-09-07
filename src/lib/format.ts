export const money = (value: number) =>
  new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: 0,
  }).format(value)
export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
export const dateKey = (date: Date | string, timezone = 'Europe/Moscow') =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(date))
export const time = (date: string, timezone = 'Europe/Moscow') =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date))
export const pluralLessons = (n: number) => {
  const a = Math.abs(n)
  return a % 10 === 1 && a % 100 !== 11
    ? 'занятие'
    : a % 10 >= 2 && a % 10 <= 4 && (a % 100 < 12 || a % 100 > 14)
      ? 'занятия'
      : 'занятий'
}
export function safeVideoUrl(value: string): string {
  if (!value.trim()) return ''
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Укажите ссылку, начинающуюся с https:// или http://')
  return url.href
}
