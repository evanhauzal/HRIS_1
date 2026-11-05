import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cx } from './Primitives'

export interface Column<T> {
  key: string
  header: ReactNode
  render: (row: T, index: number) => ReactNode
  align?: 'left' | 'right' | 'center'
  className?: string
  sortable?: boolean
  width?: string
}

export function DataTable<T>({
  columns,
  rows,
  onRowClick,
  empty,
  rowKey,
  className,
}: {
  columns: Column<T>[]
  rows: T[]
  onRowClick?: (row: T) => void
  empty?: ReactNode
  rowKey?: (row: T) => string
  className?: string
}) {
  if (!rows.length && empty) return <>{empty}</>

  return (
    <div className={cx('scrollbar-thin w-full overflow-x-auto', className)}>
      <table className="w-full min-w-[720px] border-collapse text-left">
        <thead>
          <tr className="border-b border-ink-200 bg-ink-50/70">
            {columns.map((c) => (
              <th
                key={c.key}
                style={c.width ? { width: c.width } : undefined}
                className={cx(
                  'whitespace-nowrap px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-ink-500',
                  c.align === 'right' && 'text-right',
                  c.align === 'center' && 'text-center',
                  c.className,
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey ? rowKey(row) : ((row as { id?: string }).id ?? `row-${i}`)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cx(
                'border-b border-ink-100 last:border-0',
                onRowClick && 'cursor-pointer transition-colors hover:bg-brand-50/50',
              )}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cx(
                    'px-4 py-3 text-[13px] text-ink-700',
                    c.align === 'right' && 'text-right',
                    c.align === 'center' && 'text-center',
                    c.className,
                  )}
                >
                  {c.render(row, i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Pagination({
  page,
  pageCount,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  page: number
  pageCount: number
  total: number
  pageSize: number
  onPageChange: (p: number) => void
  onPageSizeChange?: (n: number) => void
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-200 px-4 py-3">
      <p className="text-[13px] text-ink-500">
        Menampilkan <span className="font-medium text-ink-700 tabular">{from}</span>–
        <span className="font-medium text-ink-700 tabular">{to}</span> dari{' '}
        <span className="font-medium text-ink-700 tabular">{total}</span> data
      </p>
      <div className="flex items-center gap-2">
        {onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-8 rounded-lg border border-ink-200 bg-white px-2 text-[13px] text-ink-600"
          >
            {[10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n} / halaman
              </option>
            ))}
          </select>
        )}
        <div className="flex items-center gap-1">
          <button
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            aria-label="Halaman sebelumnya"
            className="flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 transition-colors hover:bg-ink-50 disabled:opacity-40"
          >
            <ChevronLeft size={16} />
          </button>
          {Array.from({ length: pageCount }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === pageCount || Math.abs(p - page) <= 1)
            .map((p, idx, arr) => {
              const prev = arr[idx - 1]
              const gap = prev !== undefined && p - prev > 1
              return (
                <span key={p} className="flex items-center gap-1">
                  {gap && <span className="px-1 text-ink-300">…</span>}
                  <button
                    onClick={() => onPageChange(p)}
                    className={cx(
                      'size-8 rounded-lg text-[13px] font-medium transition-colors',
                      p === page
                        ? 'bg-brand-600 text-white'
                        : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                    )}
                  >
                    {p}
                  </button>
                </span>
              )
            })}
          <button
            onClick={() => onPageChange(page + 1)}
            disabled={page >= pageCount}
            aria-label="Halaman berikutnya"
            className="flex size-8 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 transition-colors hover:bg-ink-50 disabled:opacity-40"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}
