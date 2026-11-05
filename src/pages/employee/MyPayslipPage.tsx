import { useMemo, useState } from 'react'
import { FileText, Download, Printer, Wallet, Receipt } from 'lucide-react'
import { useApp } from '@/store/AppContext'
import { Button, Card, CardHeader, EmptyState } from '@/components/ui/Primitives'
import { Modal } from '@/components/ui/Overlay'
import { PayrollStatusBadge } from '@/components/ui/Display'
import { PageShell } from '@/components/layout/Sidebar'
import { formatDate, formatIDR, monthLabel } from '@/lib/format'
import { buildPayslipPdf, downloadPayslipPdf } from '@/lib/payslipPdf'
import { toast } from '@/lib/toast'
import type { PayrollLine, PayrollRun } from '@/types'

export default function MyPayslipPage() {
  const { state, currentUser } = useApp()
  const [selected, setSelected] = useState<{ run: PayrollRun; line: PayrollLine } | null>(null)

  const slips = useMemo(
    () =>
      state.payrolls
        .map((run) => {
          const line = run.lines.find((l) => l.employeeId === currentUser.employeeId)
          return line ? { run, line } : null
        })
        .filter((x): x is { run: PayrollRun; line: PayrollLine } => x !== null)
        .sort((a, b) => b.run.period.localeCompare(a.run.period)),
    [state.payrolls, currentUser.employeeId],
  )

  const employee = state.employees.find((e) => e.id === currentUser.employeeId)
  const latest = slips[0]

  const printSlip = (run: PayrollRun, line: PayrollLine) => {
    if (!employee) return
    const doc = buildPayslipPdf({
      company: state.company,
      employee,
      line,
      period: run.period,
      paymentDate: run.paidAt ?? run.processedAt ?? run.createdAt,
      run,
    })
    doc.autoPrint()
    const url = doc.output('bloburl')
    window.open(url as unknown as string, '_blank')
  }

  return (
    <PageShell>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight text-ink-900">Slip Gaji Saya</h2>
          <p className="mt-1 text-[13px] text-ink-500">
            Riwayat gaji Anda atas nama {currentUser.name}. Hanya slip gaji Anda sendiri yang dapat diakses.
          </p>
        </div>
        {latest && (
          <div className="rounded-[12px] border border-ink-200 bg-white px-4 py-3 shadow-[var(--shadow-card)]">
            <p className="text-[11.5px] text-ink-400">Slip gaji terakhir</p>
            <p className="mt-0.5 text-[17px] font-semibold tabular text-brand-700">{formatIDR(latest.line.net)}</p>
            <p className="text-[11.5px] text-ink-400">{monthLabel(latest.run.period)}</p>
          </div>
        )}
      </div>

      <Card padded={false} className="overflow-hidden">
        <div className="px-5 pt-5">
          <CardHeader
            title="Daftar Slip Gaji"
            subtitle={`${slips.length} slip gaji tersedia untuk akun ini`}
          />
        </div>

        <div className="mt-4 divide-y divide-ink-100">
          {slips.length === 0 && (
            <EmptyState
              icon={<Wallet size={20} />}
              title="Belum ada slip gaji"
              description="Slip gaji akan tersedia setelah periode penggajian pertama Anda diproses oleh HR."
            />
          )}

          {slips.map(({ run, line }) => (
            <div
              key={run.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-ink-50/60"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-brand-50 text-brand-600">
                  <Receipt size={18} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-semibold text-ink-900">{monthLabel(run.period)}</p>
                  <p className="text-[12px] leading-relaxed text-ink-400">
                    Gaji kotor {formatIDR(line.gross)}
                    <br />
                    Potongan {formatIDR(line.deductions.reduce((s, d) => s + d.amount, 0))}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wide text-ink-400">Gaji Bersih</p>
                  <p className="text-[15px] font-semibold tabular text-ink-900">{formatIDR(line.net)}</p>
                </div>
                <PayrollStatusBadge status={run.status} />
                <Button size="sm" variant="outline" icon={<FileText size={14} />} onClick={() => setSelected({ run, line })}>
                  Lihat
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title="Slip Gaji"
        description={selected ? monthLabel(selected.run.period) : undefined}
        size="lg"
        footer={
          selected && employee ? (
            <>
              <Button variant="outline" icon={<Printer size={15} />} onClick={() => printSlip(selected.run, selected.line)}>
                Cetak
              </Button>
              <Button
                icon={<Download size={15} />}
                onClick={() => {
                  downloadPayslipPdf({
                    company: state.company,
                    employee,
                    line: selected.line,
                    period: selected.run.period,
                    paymentDate: selected.run.paidAt ?? selected.run.processedAt ?? selected.run.createdAt,
                    run: selected.run,
                  })
                  toast('PDF diunduh', 'Slip gaji berhasil diunduh.')
                }}
              >
                Unduh PDF
              </Button>
            </>
          ) : null
        }
      >
        {selected && employee && (
          <div className="overflow-hidden rounded-[12px] border border-ink-200">
            <div className="bg-ink-900 px-5 py-4 text-white">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[15px] font-semibold">{state.company.name}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-white/55">
                    {state.company.address}
                    <br />
                    {state.company.city} · Telp {state.company.phone} · {state.company.email}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[13px] font-semibold uppercase tracking-wider">Slip Gaji</p>
                  <p className="mt-0.5 text-[11.5px] text-white/55">{monthLabel(selected.run.period)}</p>
                </div>
              </div>
            </div>

            <div className="border-b border-ink-200 bg-ink-50/60 px-5 py-3">
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
                {[
                  ['ID Karyawan', employee.id],
                  ['Nama Lengkap', employee.name],
                  ['Departemen', employee.department],
                  ['Jabatan', employee.position],
                  ['Status', employee.employmentType],
                  ['Periode', monthLabel(selected.run.period)],
                ].map(([k, v]) => (
                  <div key={k}>
                    <p className="text-[10.5px] font-medium uppercase tracking-wide text-ink-400">{k}</p>
                    <p className="text-[13px] font-medium text-ink-800">{v}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-0 sm:grid-cols-2">
              <div className="border-b border-ink-200 p-5 sm:border-b-0 sm:border-r">
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">Pendapatan</p>
                <div className="space-y-2">
                  <div className="flex justify-between text-[13px]">
                    <span className="text-ink-600">Gaji Pokok</span>
                    <span className="font-medium tabular text-ink-800">{formatIDR(selected.line.basicSalary)}</span>
                  </div>
                  {selected.line.allowances.map((a) => (
                    <div key={a.label} className="flex justify-between text-[13px]">
                      <span className="text-ink-600">{a.label}</span>
                      <span className="font-medium tabular text-ink-800">{formatIDR(a.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-[13px]">
                    <span className="text-ink-600">Lembur ({String(selected.line.overtimeHours).replace('.', ',')} jam)</span>
                    <span className="font-medium tabular text-ink-800">{formatIDR(selected.line.overtimeAmount)}</span>
                  </div>
                  {selected.line.bonus > 0 && (
                    <div className="flex justify-between text-[13px]">
                      <span className="text-ink-600">Bonus</span>
                      <span className="font-medium tabular text-ink-800">{formatIDR(selected.line.bonus)}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-5">
                <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">Potongan</p>
                {selected.line.deductions.length === 0 ? (
                  <p className="text-[13px] text-ink-400">Tidak ada potongan</p>
                ) : (
                  <div className="space-y-2">
                    {selected.line.deductions.map((d) => (
                      <div key={d.label} className="flex justify-between text-[13px]">
                        <span className="text-ink-600">{d.label}</span>
                        <span className="font-medium tabular text-danger-600">-{formatIDR(d.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-ink-200 bg-ink-50/60 p-5">
              <div className="space-y-1.5">
                <div className="flex justify-between text-[13px]">
                  <span className="text-ink-600">Gaji Kotor (Gross)</span>
                  <span className="font-semibold tabular text-ink-800">{formatIDR(selected.line.gross)}</span>
                </div>
                <div className="flex justify-between text-[13px]">
                  <span className="text-ink-600">Total Potongan</span>
                  <span className="font-semibold tabular text-danger-600">
                    -{formatIDR(selected.line.deductions.reduce((s, d) => s + d.amount, 0))}
                  </span>
                </div>
                <div className="flex justify-between border-t border-ink-200 pt-2">
                  <span className="text-[14px] font-semibold text-ink-900">Gaji Bersih (Net)</span>
                  <span className="text-[18px] font-semibold tabular text-brand-700">{formatIDR(selected.line.net)}</span>
                </div>
              </div>
              <p className="mt-3 text-[11.5px] text-ink-400">
                Tanggal pembayaran:{' '}
                {formatDate(
                  (selected.run.paidAt ?? selected.run.processedAt ?? selected.run.createdAt).slice(0, 10),
                )}{' '}
                · Status:{' '}
                {selected.run.status === 'paid'
                  ? 'Sudah dibayar'
                  : selected.run.status === 'processed'
                    ? 'Diproses'
                    : selected.run.status === 'reviewed'
                      ? 'Direview'
                      : 'Draft'}
              </p>
              <p className="mt-2 text-[11px] text-ink-400">
                Dokumen demo — seluruh data bersifat fiktif. Powered by BAutomate.
              </p>
            </div>
          </div>
        )}
      </Modal>
    </PageShell>
  )
}
