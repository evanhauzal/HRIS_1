import { CheckCircle2, AlertCircle, Info } from 'lucide-react'
import { useToasts } from '@/lib/toast'
import { cx } from './Primitives'

const TONE = {
  success: { icon: CheckCircle2, cls: 'text-ok-600', bar: 'bg-ok-600' },
  error: { icon: AlertCircle, cls: 'text-danger-600', bar: 'bg-danger-600' },
  info: { icon: Info, cls: 'text-brand-600', bar: 'bg-brand-600' },
}

export function Toaster() {
  const toasts = useToasts()

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const conf = TONE[t.tone]
        const Icon = conf.icon
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 overflow-hidden rounded-[12px] border border-ink-200 bg-white p-3.5 shadow-[var(--shadow-pop)]"
          >
            <Icon size={18} className={cx('mt-0.5 shrink-0', conf.cls)} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-ink-900">{t.title}</p>
              {t.description && <p className="mt-0.5 text-[12px] leading-relaxed text-ink-500">{t.description}</p>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
