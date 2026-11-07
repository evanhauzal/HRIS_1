import type { ReactNode } from 'react'
import { TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import type { AttendanceStatus } from '@/types'
import { initials } from '@/lib/format'
import { Badge, cx, type BadgeTone } from './Primitives'

const AVATAR_COLORS = [
  'bg-brand-100 text-brand-700',
  'bg-ok-100 text-ok-600',
  'bg-warn-100 text-warn-600',
  'bg-violet-100 text-violet-600',
  'bg-info-100 text-info-600',
  'bg-ink-100 text-ink-600',
]

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
}) {
  const code = [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_COLORS.length
  const sizes = {
    xs: 'size-7 text-[10px] rounded-full',
    sm: 'size-8 text-[11px] rounded-full',
    md: 'size-9 text-[12px] rounded-full',
    lg: 'size-14 text-[17px] rounded-full ring-2 ring-brand-200/70',
  }
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center font-bold shadow-2xs',
        AVATAR_COLORS[code],
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  hadir: 'Hadir',
  terlambat: 'Terlambat',
  izin: 'Izin',
  sakit: 'Sakit',
  alpha: 'Alpha',
}

export const ATTENDANCE_TONE: Record<AttendanceStatus, BadgeTone> = {
  hadir: 'success',
  terlambat: 'warning',
  izin: 'info',
  sakit: 'violet',
  alpha: 'danger',
}

export function AttendanceBadge({ status }: { status: AttendanceStatus }) {
  return (
    <Badge tone={ATTENDANCE_TONE[status]} dot>
      {ATTENDANCE_LABEL[status]}
    </Badge>
  )
}

export const PAYROLL_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  reviewed: 'Direview',
  processed: 'Diproses',
  paid: 'Dibayar',
}

export const PAYROLL_STATUS_TONE: Record<string, BadgeTone> = {
  draft: 'neutral',
  reviewed: 'info',
  processed: 'brand',
  paid: 'success',
}

export function PayrollStatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={PAYROLL_STATUS_TONE[status] ?? 'neutral'} dot>
      {PAYROLL_STATUS_LABEL[status] ?? status}
    </Badge>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'brand',
  trend,
  onClick,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: LucideIcon
  tone?: 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'violet'
  trend?: { value: number; label?: string }
  onClick?: () => void
}) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700 border border-brand-200/60',
    success: 'bg-emerald-50 text-emerald-700 border border-emerald-200/60',
    warning: 'bg-amber-50 text-amber-800 border border-amber-200/60',
    danger: 'bg-rose-50 text-rose-800 border border-rose-200/60',
    info: 'bg-teal-50 text-teal-700 border border-teal-200/60',
    violet: 'bg-orange-50 text-orange-800 border border-orange-200/60',
  }

  const Comp = onClick ? 'button' : 'div'

  return (
    <Comp
      onClick={onClick}
      className={cx(
        'flex w-full items-start gap-3 rounded-2xl sm:rounded-[20px] border border-ink-200/70 bg-white p-4 sm:p-4.5 text-left shadow-[var(--shadow-card)] transition-all',
        onClick && 'hover:shadow-[var(--shadow-pop)] active:scale-[0.99] cursor-pointer',
      )}
    >
      {Icon && (
        <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-2xl shadow-2xs', tones[tone])}>
          <Icon size={19} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-medium text-ink-500">{label}</p>
        <p className="mt-1 text-[22px] font-bold leading-tight tracking-tight text-ink-900 tabular font-sans">{value}</p>
        {hint && <p className="mt-1 text-[11.5px] text-ink-400">{hint}</p>}
        {trend && (
          <p
            className={cx(
              'mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold',
              trend.value >= 0 ? 'text-brand-700' : 'text-danger-600',
            )}
          >
            {trend.value >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {trend.value >= 0 ? '+' : ''}
            {trend.value}% {trend.label ?? 'vs periode lalu'}
          </p>
        )}
      </div>
    </Comp>
  )
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-ink-200/60 pb-5">
      <div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-ink-900">{title}</h1>
        {description && <p className="mt-1 text-[13px] text-ink-500 font-medium">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}
