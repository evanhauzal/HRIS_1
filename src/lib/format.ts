const TZ = 'Asia/Jakarta'

export function todayISO(): string {
  // Tanggal kalender di Jakarta, bukan UTC.
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
}

export function currentMonth(): string {
  return todayISO().slice(0, 7)
}

export function monthLabel(period: string): string {
  const [y, m] = period.split('-').map(Number)
  const label = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: TZ }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  )
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function formatDate(iso: string): string {
  if (!iso) return '-'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return iso
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ }).format(
    new Date(Date.UTC(y, m - 1, d)),
  )
}

export function formatDateLong(iso: string): string {
  if (!iso) return '-'
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return iso
  const s = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TZ,
  }).format(new Date(Date.UTC(y, m - 1, d)))
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: TZ,
  }).format(new Date(iso))
}

export function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: TZ,
  }).format(new Date(iso))
}

export function clockNow(): string {
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: TZ,
  }).format(new Date())
}

export function formatIDR(value: number, withPrefix = true): string {
  const formatted = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
  return withPrefix ? formatted : formatted.replace('Rp', '').trim()
}

export function formatIDRCompact(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toFixed(1).replace('.', ',')} M`
  if (abs >= 1_000_000) return `Rp ${(value / 1_000_000).toFixed(1).replace('.', ',')} Jt`
  if (abs >= 1_000) return `Rp ${(value / 1_000).toFixed(0)} rb`
  return formatIDR(value)
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value)
}

export function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return '0j 0m'
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return `${h}j ${m}m`
}

export function formatHours(minutes: number): string {
  return (minutes / 60).toFixed(1).replace('.', ',')
}

export function maskBankAccount(account: string): string {
  const clean = account.replace(/\s/g, '')
  if (clean.length <= 6) return '••••'
  return `•••• ${clean.slice(-4)}`
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export function isoDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(date)
}

export function addMonths(period: string, delta: number): string {
  const [y, m] = period.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

export function daysInMonth(period: string): string[] {
  const [y, m] = period.split('-').map(Number)
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from({ length: count }, (_, i) => `${period}-${String(i + 1).padStart(2, '0')}`)
}

export function weekday(dateISO: string): number {
  const [y, m, d] = dateISO.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

export function relativeDay(iso: string): string {
  const today = todayISO()
  if (iso === today) return 'Hari ini'
  const [y, m, d] = iso.split('-').map(Number)
  const t = new Date(`${today}T00:00:00Z`).getTime()
  const diff = Math.round((t - Date.UTC(y, m - 1, d)) / 86400000)
  if (diff === 1) return 'Kemarin'
  if (diff > 0 && diff < 7) return `${diff} hari lalu`
  return formatDate(iso)
}
