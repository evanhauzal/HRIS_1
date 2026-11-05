import { useEffect, useMemo, useState } from 'react'
import {
  Wallet,
  Users,
  Gift,
  Scissors,
  RefreshCw,
  FileText,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  History,
  ShieldCheck,
  Plus,
  Trash2,
  ChevronRight,
} from 'lucide-react'
import { useApp } from '@/store/AppContext'
import type { Employee, PayrollLine, PayrollRun, PayrollStatus } from '@/types'
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Select, Skeleton, cx } from '@/components/ui/Primitives'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { ConfirmDialog, Drawer, Modal } from '@/components/ui/Overlay'
import { Avatar, PAYROLL_STATUS_LABEL, PayrollStatusBadge, StatCard } from '@/components/ui/Display'
import { PageShell } from '@/components/layout/Sidebar'
import { formatDate, formatIDR, formatIDRCompact, formatNumber, monthLabel } from '@/lib/format'
import { computePayroll } from '@/lib/payroll'
import { buildPayslipPdf, downloadPayslipPdf } from '@/lib/payslipPdf'
import { downloadCsv } from '@/lib/csv'
import { toast } from '@/lib/toast'

type Issue = { employeeId: string; message: string }

function validateLines(lines: PayrollLine[]): Issue[] {
  const issues: Issue[] = []
  for (const l of lines) {
    if (l.basicSalary <= 0) {
      issues.push({ employeeId: l.employeeId, message: 'Gaji pokok harus lebih dari 0' })
    }
    const deductionTotal = l.deductions.reduce((s, d) => s + d.amount, 0)
    if (deductionTotal > l.gross) {
      issues.push({ employeeId: l.employeeId, message: 'Total potongan melebihi gaji kotor' })
    }
    if (l.net < 0) {
      issues.push({ employeeId: l.employeeId, message: 'Gaji bersih bernilai negatif' })
    }
    if (l.gross <= 0) {
      issues.push({ employeeId: l.employeeId, message: 'Gaji kotor tidak valid' })
    }
  }
  return issues
}

function PayslipPreview({
  run,
  line,
  employee,
  company,
}: {
  run: PayrollRun
  line: PayrollLine
  employee: Employee
  company: { name: string; address: string; city: string; phone: string; email: string }
}) {
  const paymentDate = run.paidAt ?? run.processedAt ?? run.createdAt

  return (
    <div className="overflow-hidden rounded-[12px] border border-ink-200">
      <div className="bg-ink-900 px-5 py-4 text-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[15px] font-semibold">{company.name}</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-white/55">
              {company.address}
              <br />
              {company.city} · Telp {company.phone} · {company.email}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[13px] font-semibold uppercase tracking-wider">Slip Gaji</p>
            <p className="mt-0.5 text-[11.5px] text-white/55">{monthLabel(run.period)}</p>
          </div>
        </div>
      </div>

      <div className="border-b border-ink-200 bg-ink-50/60 px-5 py-3">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {[
            ['ID Karyawan', line.employeeId],
            ['Nama Lengkap', employee.name],
            ['Periode', monthLabel(run.period)],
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
              <span className="font-medium tabular text-ink-800">{formatIDR(line.basicSalary)}</span>
            </div>
            {line.allowances.map((a) => (
              <div key={a.label} className="flex justify-between text-[13px]">
                <span className="text-ink-600">{a.label}</span>
                <span className="font-medium tabular text-ink-800">{formatIDR(a.amount)}</span>
              </div>
            ))}
            <div className="flex justify-between text-[13px]">
              <span className="text-ink-600">Lembur ({String(line.overtimeHours).replace('.', ',')} jam)</span>
              <span className="font-medium tabular text-ink-800">{formatIDR(line.overtimeAmount)}</span>
            </div>
            {line.bonus > 0 && (
              <div className="flex justify-between text-[13px]">
                <span className="text-ink-600">Bonus</span>
                <span className="font-medium tabular text-ink-800">{formatIDR(line.bonus)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="p-5">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">Potongan</p>
          {line.deductions.length === 0 ? (
            <p className="text-[13px] text-ink-400">Tidak ada potongan</p>
          ) : (
            <div className="space-y-2">
              {line.deductions.map((d) => (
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
            <span className="font-semibold tabular text-ink-800">{formatIDR(line.gross)}</span>
          </div>
          <div className="flex justify-between text-[13px]">
            <span className="text-ink-600">Total Potongan</span>
            <span className="font-semibold tabular text-danger-600">
              -{formatIDR(line.deductions.reduce((s, d) => s + d.amount, 0))}
            </span>
          </div>
          <div className="flex justify-between border-t border-ink-200 pt-2">
            <span className="text-[14px] font-semibold text-ink-900">Gaji Bersih (Net)</span>
            <span className="text-[18px] font-semibold tabular text-brand-700">{formatIDR(line.net)}</span>
          </div>
        </div>
        <p className="mt-3 text-[11.5px] text-ink-400">
          Tanggal pembayaran: {formatDate(paymentDate)} · Status:{' '}
          {PAYROLL_STATUS_LABEL[run.status] ?? run.status}
        </p>
        <p className="mt-2 text-[11px] text-ink-400">
          Dokumen demo — seluruh data bersifat fiktif. Powered by BAutomate.
        </p>
      </div>
    </div>
  )
}

export default function PayrollPage() {
  const { state, currentUser, employeeById, upsertPayroll, setPayrollStatus, updateLine } = useApp()
  const isAdmin = currentUser.role === 'admin'
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<string>(state.payrolls[0]?.period ?? '')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState('all')
  const [detailId, setDetailId] = useState<string | null>(null)
  const [payslipId, setPayslipId] = useState<string | null>(null)
  const [confirmProcess, setConfirmProcess] = useState(false)
  const [confirmPay, setConfirmPay] = useState(false)
  const [validation, setValidation] = useState<Issue[] | null>(null)
  const [bonusDraft, setBonusDraft] = useState(0)
  const [newDeduction, setNewDeduction] = useState({ label: '', amount: 0 })

  useEffect(() => {
    const t = window.setTimeout(() => setLoading(false), 250)
    return () => window.clearTimeout(t)
  }, [])

  const run = useMemo(
    () => state.payrolls.find((p) => p.period === period) ?? null,
    [state.payrolls, period],
  )

  const lines = useMemo(() => run?.lines ?? [], [run])

  const totals = useMemo(() => {
    const net = lines.reduce((s, l) => s + l.net, 0)
    const gross = lines.reduce((s, l) => s + l.gross, 0)
    const allowances = lines.reduce((s, l) => s + l.allowances.reduce((x, a) => x + a.amount, 0), 0)
    const deductions = lines.reduce((s, l) => s + l.deductions.reduce((x, d) => x + d.amount, 0), 0)
    return { net, gross, allowances, deductions }
  }, [lines])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return lines.filter((l) => {
      const emp = employeeById(l.employeeId)
      if (!emp) return false
      if (deptFilter !== 'all' && emp.department !== deptFilter) return false
      if (!q) return true
      return emp.name.toLowerCase().includes(q) || emp.id.toLowerCase().includes(q)
    })
  }, [lines, search, deptFilter, employeeById])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const paged = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const issueMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const i of validateLines(lines)) map.set(i.employeeId, i.message)
    return map
  }, [lines])

  const detailLine = detailId ? lines.find((l) => l.employeeId === detailId) ?? null : null
  const detailEmployee = detailId ? employeeById(detailId) : undefined
  const payslipLine = payslipId ? lines.find((l) => l.employeeId === payslipId) ?? null : null
  const payslipEmployee = payslipId ? employeeById(payslipId) : undefined

  const availablePeriods = useMemo(() => {
    const set = new Set(state.payrolls.map((p) => p.period))
    const now = new Date()
    const cur = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    set.add(cur)
    for (let i = 1; i <= 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
    }
    return [...set].sort((a, b) => b.localeCompare(a))
  }, [state.payrolls])

  const handleRecompute = () => {
    const computed = computePayroll(state, period)
    const existing = state.payrolls.find((p) => p.period === period)
    const next: PayrollRun = {
      id: existing?.id ?? `PAY-${period}`,
      period,
      status: existing && existing.status !== 'draft' ? existing.status : 'draft',
      lines: computed,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      processedAt: existing?.processedAt,
      paidAt: existing?.paidAt,
      processedBy: existing?.processedBy,
    }
    upsertPayroll(next)
    setValidation(null)
    toast('Payroll dihitung ulang', `${formatNumber(computed.length)} data gaji untuk ${monthLabel(period)}.`)
  }

  const handleValidate = () => {
    const issues = validateLines(lines)
    setValidation(issues)
    if (issues.length === 0) {
      toast('Validasi berhasil', 'Seluruh data penggajian valid dan siap diproses.', 'success')
    } else {
      toast('Validasi menemukan masalah', `${issues.length} data perlu diperbaiki.`, 'error')
    }
  }

  const handleApplyBonus = () => {
    if (!detailId || !run) return
    updateLine(run.id, detailId, { bonus: bonusDraft })
    toast('Bonus diperbarui', `Bonus ${employeeById(detailId)?.name ?? ''} disimpan.`)
  }

  const handleAddDeduction = () => {
    if (!detailId || !run || !newDeduction.label.trim() || newDeduction.amount <= 0) return
    const line = lines.find((l) => l.employeeId === detailId)
    if (!line) return
    updateLine(run.id, detailId, {
      deductions: [...line.deductions, { label: newDeduction.label.trim(), amount: newDeduction.amount }],
    })
    setNewDeduction({ label: '', amount: 0 })
    toast('Potongan ditambahkan', 'Komponen potongan berhasil ditambahkan.')
  }

  const handleRemoveDeduction = (index: number) => {
    if (!detailId || !run) return
    const line = lines.find((l) => l.employeeId === detailId)
    if (!line) return
    updateLine(run.id, detailId, { deductions: line.deductions.filter((_, i) => i !== index) })
  }

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ['ID Karyawan', 'Nama Karyawan', 'Departemen', 'Gaji Pokok', 'Tunjangan', 'Lembur', 'Potongan', 'Total Gaji'],
    ]
    for (const l of filtered) {
      const emp = employeeById(l.employeeId)
      rows.push([
        l.employeeId,
        emp?.name ?? '-',
        emp?.department ?? '-',
        l.basicSalary,
        l.allowances.reduce((s, a) => s + a.amount, 0),
        l.overtimeAmount,
        l.deductions.reduce((s, d) => s + d.amount, 0),
        l.net,
      ])
    }
    downloadCsv(`payroll-${period}`, rows)
    toast('CSV diunduh', `${formatNumber(rows.length - 1)} baris data payroll diekspor.`)
  }

  const columns: Column<PayrollLine>[] = [
    {
      key: 'id',
      header: 'ID',
      render: (l) => <span className="text-[12.5px] text-ink-500 tabular">{l.employeeId}</span>,
    },
    {
      key: 'name',
      header: 'Nama Karyawan',
      render: (l) => {
        const emp = employeeById(l.employeeId)
        return (
          <div className="flex items-center gap-2.5">
            <Avatar name={emp?.name ?? '-'} size="xs" />
            <div className="min-w-0">
              <p className="truncate font-medium text-ink-800">{emp?.name ?? '-'}</p>
              <p className="truncate text-[11.5px] text-ink-400">{emp?.position ?? '-'}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'dept',
      header: 'Departemen',
      render: (l) => <span className="text-[12.5px] text-ink-600">{employeeById(l.employeeId)?.department ?? '-'}</span>,
    },
    {
      key: 'basic',
      header: 'Gaji Pokok',
      align: 'right',
      render: (l) => <span className="tabular text-ink-700">{formatIDR(l.basicSalary)}</span>,
    },
    {
      key: 'allowance',
      header: 'Tunjangan',
      align: 'right',
      render: (l) => (
        <span className="tabular text-ink-700">{formatIDR(l.allowances.reduce((s, a) => s + a.amount, 0))}</span>
      ),
    },
    {
      key: 'ot',
      header: 'Lembur',
      align: 'right',
      render: (l) => (
        <div>
          <p className="tabular text-ink-700">{formatIDR(l.overtimeAmount)}</p>
          <p className="text-[11px] text-ink-400">{String(l.overtimeHours).replace('.', ',')} jam</p>
        </div>
      ),
    },
    {
      key: 'deduction',
      header: 'Potongan',
      align: 'right',
      render: (l) => (
        <span className="tabular text-danger-600">{formatIDR(l.deductions.reduce((s, d) => s + d.amount, 0))}</span>
      ),
    },
    {
      key: 'total',
      header: 'Total Gaji',
      align: 'right',
      render: (l) => <span className="font-semibold tabular text-ink-900">{formatIDR(l.net)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (l) =>
        issueMap.has(l.employeeId) ? (
          <Badge tone="danger" dot>
            Perlu Dikoreksi
          </Badge>
        ) : (
          <Badge tone="success" dot>
            Valid
          </Badge>
        ),
    },
    {
      key: 'action',
      header: 'Aksi',
      align: 'right',
      render: (l) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(ev) => {
              ev.stopPropagation()
              setDetailId(l.employeeId)
              setBonusDraft(l.bonus)
            }}
            className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700"
            title="Lihat rincian"
          >
            <FileText size={15} />
          </button>
          <button
            onClick={(ev) => {
              ev.stopPropagation()
              setPayslipId(l.employeeId)
            }}
            className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700"
            title="Slip gaji"
          >
            <Download size={15} />
          </button>
        </div>
      ),
    },
  ]

  const status: PayrollStatus = run?.status ?? 'draft'
  // Manager menjalankan alur persetujuan (review); finalisasi dan pembayaran hanya HR/Admin.
  const canReview = status === 'draft'
  const canProcess = isAdmin && status === 'reviewed'
  const canPay = isAdmin && status === 'processed'

  if (loading) {
    return (
      <PageShell>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="mt-5 h-96" />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[19px] font-semibold tracking-tight text-ink-900">Penggajian Karyawan</h2>
          <p className="mt-1 text-[13px] text-ink-500">
            Periode {monthLabel(period)} · {formatNumber(lines.length)} karyawan aktif
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={period} onChange={(e) => { setPeriod(e.target.value); setPage(1); setValidation(null) }} className="w-48">
            {availablePeriods.map((p) => (
              <option key={p} value={p}>
                {monthLabel(p)}
              </option>
            ))}
          </Select>
          {isAdmin && (
            <Button variant="outline" icon={<RefreshCw size={15} />} onClick={handleRecompute}>
              Hitung Ulang
            </Button>
          )}
          <Button variant="outline" icon={<Download size={15} />} onClick={exportCsv}>
            Ekspor CSV
          </Button>
        </div>
      </div>

      {/* Alur status */}
      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[12.5px] font-medium text-ink-500">Status penggajian:</span>
            <PayrollStatusBadge status={status} />
            <span className="text-[12px] text-ink-400">
              {run?.processedAt ? `Diperbarui ${formatDate(run.processedAt.slice(0, 10))}` : 'Belum diproses'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!canReview}
              onClick={() => {
                if (!run) return
                setPayrollStatus(run.id, 'reviewed')
                toast('Status diperbarui', 'Penggajian ditandai sudah direview.')
              }}
            >
              Tandai Direview
            </Button>
            <Button
              size="sm"
              disabled={!canProcess}
              onClick={() => setConfirmProcess(true)}
              icon={<ShieldCheck size={14} />}
            >
              Proses Payroll
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canPay}
              onClick={() => setConfirmPay(true)}
              icon={<CheckCircle2 size={14} />}
            >
              Tandai Dibayar
            </Button>
          </div>
        </div>
        <p className="mt-2.5 text-[11.5px] text-ink-400">
          {status === 'draft' && 'Tinjau dan sesuaikan komponen gaji, lalu validasi sebelum memproses payroll.'}
          {status === 'reviewed' && 'Data sudah direview. Pastikan validasi lolos sebelum memproses payroll.'}
          {status === 'processed' && 'Payroll sudah diproses. Slip gaji siap diunduh untuk setiap karyawan.'}
          {status === 'paid' && 'Payroll periode ini sudah dibayar dan bersifat final. Status hanya dapat maju satu tahap: Draft → Direview → Diproses → Dibayar.'}
        </p>
      </Card>

      {/* Ringkasan */}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Payroll" value={formatIDRCompact(totals.net)} icon={Wallet} hint={`Gaji bersih ${formatNumber(lines.length)} karyawan`} />
        <StatCard label="Total Karyawan" value={formatNumber(lines.length)} icon={Users} tone="info" hint="Karyawan aktif dalam periode ini" />
        <StatCard label="Total Tunjangan" value={formatIDRCompact(totals.allowances)} icon={Gift} tone="violet" hint="Akumulasi tunjangan tetap" />
        <StatCard label="Total Potongan" value={formatIDRCompact(totals.deductions)} icon={Scissors} tone="danger" hint="BPJS, absensi, dan lainnya" />
        <StatCard
          label="Status Penggajian"
          value={<span className="text-[17px]">{status === 'paid' ? 'Dibayar' : status === 'processed' ? 'Diproses' : status === 'reviewed' ? 'Direview' : 'Draft'}</span>}
          icon={CheckCircle2}
          tone={status === 'paid' ? 'success' : status === 'processed' ? 'brand' : 'warning'}
          hint={monthLabel(period)}
        />
      </div>

      {/* Validasi */}
      {validation && (
        <Card
          className={cx('mb-5', validation.length === 0 ? 'border-ok-600/30 bg-ok-100/40' : 'border-danger-600/30 bg-danger-100/40')}
        >
          <div className="flex items-start gap-3">
            {validation.length === 0 ? (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-ok-600" />
            ) : (
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-danger-600" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold text-ink-900">
                {validation.length === 0
                  ? 'Validasi berhasil — seluruh data penggajian valid'
                  : `Validasi menemukan ${validation.length} masalah`}
              </p>
              {validation.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {validation.slice(0, 6).map((v) => (
                    <li key={v.employeeId} className="text-[12.5px] text-ink-600">
                      <span className="font-medium text-ink-800">
                        {employeeById(v.employeeId)?.name ?? v.employeeId}
                      </span>{' '}
                      — {v.message}
                    </li>
                  ))}
                  {validation.length > 6 && (
                    <li className="text-[12px] text-ink-400">… dan {validation.length - 6} masalah lainnya</li>
                  )}
                </ul>
              )}
            </div>
            <Button size="sm" variant="outline" onClick={() => setValidation(null)}>
              Tutup
            </Button>
          </div>
        </Card>
      )}

      {/* Tabel */}
      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-200 px-4 py-3">
          <div>
            <h3 className="text-[15px] font-semibold text-ink-900">Rincian Gaji</h3>
            <p className="mt-0.5 text-[12.5px] text-ink-500">
              {run ? `Periode ${monthLabel(run.period)}` : 'Belum ada run payroll untuk periode ini'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setPage(1) }} className="w-44">
              <option value="all">Semua Departemen</option>
              {[...new Set(state.employees.map((e) => e.department))].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1) }}
              placeholder="Cari nama atau ID..."
              className="w-52"
            />
            <Button size="sm" variant="outline" onClick={handleValidate} icon={<ShieldCheck size={14} />}>
              Validasi
            </Button>
          </div>
        </div>

        {lines.length === 0 ? (
          <EmptyState
            icon={<Wallet size={20} />}
            title="Belum ada data penggajian"
            description="Tidak ada run payroll untuk periode ini. Tekan “Hitung Ulang” untuk menghitung dari data karyawan aktif dan absensi."
            action={
              <Button icon={<RefreshCw size={15} />} onClick={handleRecompute}>
                Hitung Ulang Payroll
              </Button>
            }
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={paged}
              rowKey={(l) => l.employeeId}
              onRowClick={(l) => {
                setDetailId(l.employeeId)
                setBonusDraft(l.bonus)
              }}
            />
            <Pagination
              page={currentPage}
              pageCount={pageCount}
              total={filtered.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(n) => { setPageSize(n); setPage(1) }}
            />
          </>
        )}
      </Card>

      {/* Riwayat */}
      <Card className="mt-5">
        <CardHeader title="Riwayat Penggajian" subtitle="Daftar periode penggajian yang pernah dibuat" />
        <div className="mt-3 divide-y divide-ink-100">
          {state.payrolls.map((p) => {
            const total = p.lines.reduce((s, l) => s + l.net, 0)
            const active = p.period === period
            return (
              <button
                key={p.id}
                onClick={() => { setPeriod(p.period); setPage(1); setValidation(null) }}
                className={cx(
                  'flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-ink-50',
                  active && 'bg-brand-50/50',
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <History size={16} className="shrink-0 text-ink-400" />
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-ink-800">{monthLabel(p.period)}</p>
                    <p className="truncate text-[11.5px] text-ink-400">
                      {formatNumber(p.lines.length)} karyawan ·{' '}
                      {p.paidAt ? `Dibayar ${formatDate(p.paidAt.slice(0, 10))}` : p.processedAt ? `Diproses ${formatDate(p.processedAt.slice(0, 10))}` : 'Belum diproses'}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-[13px] font-semibold tabular text-ink-900">{formatIDR(total)}</span>
                  <PayrollStatusBadge status={p.status} />
                  <ChevronRight size={16} className="text-ink-300" />
                </div>
              </button>
            )
          })}
          {state.payrolls.length === 0 && (
            <p className="py-6 text-center text-[13px] text-ink-400">Belum ada riwayat penggajian.</p>
          )}
        </div>
      </Card>

      {/* Drawer rincian gaji */}
      <Drawer
        open={!!detailLine}
        onClose={() => setDetailId(null)}
        title="Rincian Gaji Karyawan"
        description={detailEmployee ? `${detailEmployee.name} · ${detailEmployee.id} · ${detailEmployee.department}` : undefined}
        footer={
          detailLine ? (
            <>
              <Button
                variant="outline"
                icon={<Download size={15} />}
                onClick={() => {
                  if (!run || !detailEmployee) return
                  downloadPayslipPdf({
                    company: state.company,
                    employee: detailEmployee,
                    line: detailLine,
                    period: run.period,
                    paymentDate: run.paidAt ?? run.processedAt ?? run.createdAt,
                    run,
                  })
                  toast('PDF diunduh', 'Slip gaji berhasil diunduh.')
                }}
              >
                Unduh Slip Gaji
              </Button>
              <Button onClick={() => setPayslipId(detailId)} icon={<FileText size={15} />}>
                Pratinjau Slip
              </Button>
            </>
          ) : null
        }
      >
        {detailLine && detailEmployee && run && (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <Avatar name={detailEmployee.name} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-ink-900">{detailEmployee.name}</p>
                <p className="truncate text-[12.5px] text-ink-500">
                  {detailEmployee.position} · {detailEmployee.department}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['Gaji Pokok', formatIDR(detailLine.basicSalary)],
                ['Gaji Kotor', formatIDR(detailLine.gross)],
                ['Gaji Bersih', formatIDR(detailLine.net)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-[10px] border border-ink-200 bg-ink-50/60 p-3">
                  <p className="text-[11.5px] text-ink-400">{k}</p>
                  <p className="mt-0.5 text-[15px] font-semibold tabular text-ink-900">{v}</p>
                </div>
              ))}
            </div>

            <div>
              <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-ink-400">Komponen Pendapatan</p>
              <div className="space-y-1.5 rounded-[10px] border border-ink-200 p-3">
                <div className="flex justify-between text-[13px]">
                  <span className="text-ink-600">Gaji Pokok</span>
                  <span className="tabular text-ink-800">{formatIDR(detailLine.basicSalary)}</span>
                </div>
                {detailLine.allowances.map((a) => (
                  <div key={a.label} className="flex justify-between text-[13px]">
                    <span className="text-ink-600">{a.label}</span>
                    <span className="tabular text-ink-800">{formatIDR(a.amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-[13px]">
                  <span className="text-ink-600">Lembur ({String(detailLine.overtimeHours).replace('.', ',')} jam)</span>
                  <span className="tabular text-ink-800">{formatIDR(detailLine.overtimeAmount)}</span>
                </div>
                {detailLine.bonus > 0 && (
                  <div className="flex justify-between text-[13px]">
                    <span className="text-ink-600">Bonus</span>
                    <span className="tabular text-ink-800">{formatIDR(detailLine.bonus)}</span>
                  </div>
                )}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wider text-ink-400">Komponen Potongan</p>
              {detailLine.deductions.length === 0 ? (
                <p className="rounded-[10px] border border-ink-200 p-3 text-[13px] text-ink-400">Tidak ada potongan</p>
              ) : (
                <div className="space-y-1.5 rounded-[10px] border border-ink-200 p-3">
                  {detailLine.deductions.map((d, i) => (
                    <div key={`${d.label}-${i}`} className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="text-ink-600">{d.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="tabular text-danger-600">-{formatIDR(d.amount)}</span>
                        <button
                          onClick={() => handleRemoveDeduction(i)}
                          className="rounded p-1 text-ink-300 transition-colors hover:bg-danger-100 hover:text-danger-600"
                          title="Hapus potongan"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-2 text-[11.5px] text-ink-400">
                Potongan absensi: {formatIDR(detailLine.attendanceDeduction)} — dihitung otomatis dari catatan kehadiran
                periode {monthLabel(run.period)}.
              </p>
            </div>

            {isAdmin ? (
            <div className="rounded-[10px] border border-ink-200 bg-ink-50/60 p-4">
              <p className="mb-3 text-[12.5px] font-semibold text-ink-800">Penyesuaian oleh HR</p>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <Field label="Bonus / Insentif" hint="Nilai bonus akan ditambahkan ke gaji kotor.">
                  <Input
                    type="number"
                    min={0}
                    value={bonusDraft}
                    onChange={(e) => setBonusDraft(Number(e.target.value) || 0)}
                  />
                </Field>
                <Button variant="secondary" icon={<Plus size={15} />} onClick={handleApplyBonus}>
                  Simpan Bonus
                </Button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <Field label="Nama Potongan">
                  <Input
                    value={newDeduction.label}
                    onChange={(e) => setNewDeduction((d) => ({ ...d, label: e.target.value }))}
                    placeholder="Contoh: Pinjaman Karyawan"
                  />
                </Field>
                <Field label="Nominal">
                  <Input
                    type="number"
                    min={0}
                    value={newDeduction.amount || ''}
                    onChange={(e) => setNewDeduction((d) => ({ ...d, amount: Number(e.target.value) || 0 }))}
                  />
                </Field>
                <Button variant="secondary" onClick={handleAddDeduction}>
                  Tambah
                </Button>
              </div>
            </div>
            ) : (
              <p className="rounded-[10px] border border-ink-200 bg-ink-50/60 p-4 text-[12.5px] text-ink-500">
                Penyesuaian komponen gaji hanya dapat dilakukan oleh HR/Admin. Manager dapat meninjau dan memberi
                persetujuan.
              </p>
            )}
          </div>
        )}
      </Drawer>

      {/* Pratinjau slip gaji */}
      <Modal
        open={!!payslipLine}
        onClose={() => setPayslipId(null)}
        title="Pratinjau Slip Gaji"
        description={payslipEmployee ? `${payslipEmployee.name} · ${monthLabel(period)}` : undefined}
        size="lg"
        footer={
          payslipLine && payslipEmployee && run ? (
            <>
              <Button
                variant="outline"
                icon={<Printer size={15} />}
                onClick={() => {
                  const doc = buildPayslipPdf({
                    company: state.company,
                    employee: payslipEmployee,
                    line: payslipLine,
                    period: run.period,
                    paymentDate: run.paidAt ?? run.processedAt ?? run.createdAt,
                    run,
                  })
                  doc.autoPrint()
                  const url = doc.output('bloburl')
                  window.open(url as unknown as string, '_blank')
                }}
              >
                Cetak
              </Button>
              <Button
                icon={<Download size={15} />}
                onClick={() => {
                  downloadPayslipPdf({
                    company: state.company,
                    employee: payslipEmployee,
                    line: payslipLine,
                    period: run.period,
                    paymentDate: run.paidAt ?? run.processedAt ?? run.createdAt,
                    run,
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
        {payslipLine && payslipEmployee && run && (
          <PayslipPreview
            run={run}
            line={payslipLine}
            employee={payslipEmployee}
            company={state.company}
          />
        )}
      </Modal>

      <ConfirmDialog
        open={confirmProcess}
        onClose={() => setConfirmProcess(false)}
        onConfirm={() => {
          if (!run) return
          setPayrollStatus(run.id, 'processed')
          setConfirmProcess(false)
          toast('Payroll diproses', `Penggajian ${monthLabel(period)} berstatus Diproses.`)
        }}
        title="Konfirmasi proses payroll"
        message={
          <>
            Anda akan memproses penggajian periode <strong className="text-ink-800">{monthLabel(period)}</strong> untuk{' '}
            {formatNumber(lines.length)} karyawan dengan total gaji bersih{' '}
            <strong className="text-ink-800">{formatIDR(totals.net)}</strong>. Setelah diproses, slip gaji dapat
            diunduh untuk setiap karyawan.
          </>
        }
        confirmLabel="Proses Sekarang"
      />

      <ConfirmDialog
        open={confirmPay}
        onClose={() => setConfirmPay(false)}
        onConfirm={() => {
          if (!run) return
          setPayrollStatus(run.id, 'paid')
          setConfirmPay(false)
          toast('Payroll ditandai dibayar', `Penggajian ${monthLabel(period)} berstatus Dibayar.`)
        }}
        title="Tandai payroll sudah dibayar"
        message={
          <>
            Periode <strong className="text-ink-800">{monthLabel(period)}</strong> akan ditandai sebagai{' '}
            <strong className="text-ink-800">Dibayar</strong> sebesar{' '}
            <strong className="text-ink-800">{formatIDR(totals.net)}</strong>. Tindakan ini menjadi catatan final
            penggajian periode tersebut.
          </>
        }
        confirmLabel="Tandai Dibayar"
      />
    </PageShell>
  )
}
