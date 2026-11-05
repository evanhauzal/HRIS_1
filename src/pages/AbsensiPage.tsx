import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  Clock,
  Download,
  MapPin,
  PencilLine,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import type { Attendance, AttendanceStatus, Employee } from '@/types'
import { useApp } from '@/store/AppContext'
import { PageShell } from '@/components/layout/Sidebar'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  SearchInput,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/Primitives'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { Drawer, Modal } from '@/components/ui/Overlay'
import { ATTENDANCE_LABEL, AttendanceBadge, Avatar, PageHeader, StatCard } from '@/components/ui/Display'
import { downloadCsv } from '@/lib/csv'
import { toast } from '@/lib/toast'
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatTime,
  todayISO,
} from '@/lib/format'

const DEPARTMENTS = [
  'HR & Administration',
  'Finance',
  'Operations',
  'Marketing',
  'Sales',
  'IT',
  'Management',
] as const

const STATUS_OPTIONS: { value: AttendanceStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Semua status' },
  { value: 'hadir', label: 'Hadir' },
  { value: 'terlambat', label: 'Terlambat' },
  { value: 'izin', label: 'Izin' },
  { value: 'sakit', label: 'Sakit' },
  { value: 'alpha', label: 'Alpha' },
]

function jakartaMinutes(iso: string | null): number | null {
  if (!iso) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso))
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0')
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  return hour * 60 + minute
}

function thresholdMinutes(threshold: string): number {
  const [h, m] = threshold.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function lateMinutes(record: Attendance, threshold: string): number {
  const actual = jakartaMinutes(record.checkIn)
  if (actual === null) return 0
  return Math.max(0, actual - thresholdMinutes(threshold))
}

interface CorrectionForm {
  checkIn: string
  checkOut: string
  status: AttendanceStatus
  location: string
  note: string
}

function toTimeInput(iso: string | null): string {
  if (!iso) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return `${get('hour')}:${get('minute')}`
}

function fromTimeInput(dateISO: string, value: string): string | null {
  if (!value) return null
  // Nilai input dibaca sebagai waktu dinding Asia/Jakarta, bukan waktu lokal browser.
  const parsed = new Date(`${dateISO}T${value}:00+07:00`)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toISOString()
}

export default function AbsensiPage() {
  const { state, currentUser, updateAttendance, logAudit } = useApp()
  const canCorrect = currentUser.role === 'admin'
  const canApprove = currentUser.role === 'admin' || currentUser.role === 'manager'

  const handleApprove = (row: Attendance, approved: boolean) => {
    updateAttendance(row.id, {
      approved,
      approvedBy: currentUser.name,
      approvedAt: new Date().toISOString(),
    })
    logAudit(
      approved ? 'Setujui izin' : 'Tolak izin',
      row.id,
      `${employeeMap.get(row.employeeId)?.name ?? row.employeeId} · ${formatDate(row.date)}`,
    )
    toast(
      approved ? 'Persetujuan diberikan' : 'Pengajuan ditolak',
      `${employeeMap.get(row.employeeId)?.name ?? row.employeeId} · ${formatDate(row.date)}`,
      approved ? 'success' : 'info',
    )
  }
  const today = todayISO()

  const [loading, setLoading] = useState(true)
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [department, setDepartment] = useState('all')
  const [status, setStatus] = useState<AttendanceStatus | 'all'>('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [detail, setDetail] = useState<Attendance | null>(null)
  const [editing, setEditing] = useState<Attendance | null>(null)
  const [form, setForm] = useState<CorrectionForm | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 250)
    return () => window.clearTimeout(id)
  }, [])

  const employeeMap = useMemo(() => {
    const map = new Map<string, Employee>()
    for (const e of state.employees) map.set(e.id, e)
    return map
  }, [state.employees])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return state.attendance
      .filter((a) => {
        if (startDate && a.date < startDate) return false
        if (endDate && a.date > endDate) return false
        if (status !== 'all' && a.status !== status) return false
        if (department !== 'all') {
          const emp = employeeMap.get(a.employeeId)
          if (!emp || emp.department !== department) return false
        }
        if (q) {
          const emp = employeeMap.get(a.employeeId)
          const name = emp?.name.toLowerCase() ?? ''
          if (!name.includes(q) && !a.employeeId.toLowerCase().includes(q)) return false
        }
        return true
      })
      .sort((a, b) => (a.date === b.date ? a.employeeId.localeCompare(b.employeeId) : b.date.localeCompare(a.date)))
  }, [state.attendance, startDate, endDate, status, department, query, employeeMap])

  const counts = useMemo(() => {
    const c = { hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpha: 0 }
    for (const a of filtered) c[a.status] += 1
    return c
  }, [filtered])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, pageCount)
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  useEffect(() => {
    setPage(1)
  }, [startDate, endDate, department, status, query, pageSize])

  const resetFilters = () => {
    setStartDate(today)
    setEndDate(today)
    setDepartment('all')
    setStatus('all')
    setQuery('')
  }

  const handleExport = () => {
    if (!filtered.length) {
      toast('Tidak ada data', 'Tidak ada data absensi pada filter saat ini.', 'error')
      return
    }
    const rows: (string | number)[][] = [
      ['ID Karyawan', 'Nama', 'Departemen', 'Tanggal', 'Jam Masuk', 'Jam Pulang', 'Durasi (menit)', 'Status', 'Lokasi', 'Catatan'],
      ...filtered.map((a) => {
        const emp = employeeMap.get(a.employeeId)
        return [
          a.employeeId,
          emp?.name ?? '-',
          emp?.department ?? '-',
          a.date,
          a.checkIn ? formatTime(a.checkIn) : '-',
          a.checkOut ? formatTime(a.checkOut) : '-',
          a.workMinutes,
          ATTENDANCE_LABEL[a.status],
          a.location ?? '-',
          a.note ?? '',
        ]
      }),
    ]
    downloadCsv(`absensi-${startDate}-sd-${endDate}`, rows)
    toast('Ekspor berhasil', `${filtered.length} baris absensi diunduh sebagai CSV.`)
  }

  const openEdit = (record: Attendance) => {
    setEditing(record)
    setForm({
      checkIn: toTimeInput(record.checkIn),
      checkOut: toTimeInput(record.checkOut),
      status: record.status,
      location: record.location ?? '',
      note: record.note ?? '',
    })
    setFormError(null)
  }

  const submitCorrection = () => {
    if (!editing || !form) return
    if (!form.checkIn && form.status !== 'izin' && form.status !== 'sakit' && form.status !== 'alpha') {
      setFormError('Jam masuk wajib diisi untuk status Hadir atau Terlambat.')
      return
    }
    const checkIn = fromTimeInput(editing.date, form.checkIn)
    const checkOut = fromTimeInput(editing.date, form.checkOut)
    if (checkIn && checkOut && new Date(checkOut) < new Date(checkIn)) {
      setFormError('Jam pulang tidak boleh lebih awal dari jam masuk.')
      return
    }

    const workMinutes =
      checkIn && checkOut
        ? Math.max(
            0,
            Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 60000) - state.schedule.breakMinutes,
          )
        : 0
    const overtimeMinutes =
      checkIn && checkOut
        ? Math.max(0, Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 60000) - 9 * 60)
        : 0

    updateAttendance(editing.id, {
      checkIn,
      checkOut,
      status: form.status,
      location: form.location.trim() || null,
      note: form.note.trim() || undefined,
      workMinutes,
      overtimeMinutes,
      corrected: true,
      correctedBy: currentUser.name,
      correctedAt: new Date().toISOString(),
    })
    logAudit('Koreksi absensi', editing.id, `Absensi ${editing.employeeId} tanggal ${editing.date} dikoreksi`)
    setEditing(null)
    setForm(null)
    toast('Koreksi tersimpan', 'Data absensi diperbarui dan tercatat pada jejak audit.')
  }

  const columns: Column<Attendance>[] = [
    {
      key: 'employee',
      header: 'Nama Karyawan',
      render: (row) => {
        const emp = employeeMap.get(row.employeeId)
        return (
          <div className="flex items-center gap-2.5">
            <Avatar name={emp?.name ?? row.employeeId} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-medium text-ink-900">{emp?.name ?? row.employeeId}</p>
              <p className="text-[12px] text-ink-400">{row.employeeId}</p>
            </div>
          </div>
        )
      },
    },
    {
      key: 'date',
      header: 'Tanggal',
      render: (row) => <span className="tabular whitespace-nowrap">{formatDate(row.date)}</span>,
    },
    {
      key: 'checkIn',
      header: 'Jam Masuk',
      render: (row) => {
        if (!row.checkIn) return <span className="text-ink-300">—</span>
        const late = lateMinutes(row, state.schedule.checkIn)
        return (
          <div>
            <p className="tabular font-medium text-ink-800">{formatTime(row.checkIn)}</p>
            {row.status === 'terlambat' && (
              <p className="text-[12px] text-warn-600">Telat {late} menit</p>
            )}
          </div>
        )
      },
    },
    {
      key: 'checkOut',
      header: 'Jam Pulang',
      render: (row) => {
        if (!row.checkOut) {
          return row.checkIn ? (
            <Badge tone="warning" dot>
              Belum checkout
            </Badge>
          ) : (
            <span className="text-ink-300">—</span>
          )
        }
        return <span className="tabular font-medium text-ink-800">{formatTime(row.checkOut)}</span>
      },
    },
    {
      key: 'duration',
      header: 'Durasi Kerja',
      align: 'right',
      render: (row) => <span className="tabular text-ink-600">{formatDuration(row.workMinutes)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <AttendanceBadge status={row.status} />
          {(row.status === 'izin' || row.status === 'sakit') && (
            <Badge tone={row.approved === true ? 'success' : row.approved === false ? 'danger' : 'warning'} dot>
              {row.approved === true ? 'Disetujui' : row.approved === false ? 'Ditolak' : 'Menunggu persetujuan'}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Lokasi',
      render: (row) =>
        row.location ? (
          <span className="inline-flex items-center gap-1 text-ink-600">
            <MapPin size={13} className="shrink-0 text-ink-400" />
            <span className="truncate">{row.location}</span>
          </span>
        ) : (
          <span className="text-ink-300">—</span>
        ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(ev) => {
              ev.stopPropagation()
              setDetail(row)
            }}
            className="rounded-lg px-2 py-1 text-[12.5px] font-medium text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-800"
          >
            Detail
          </button>
          {canCorrect && (
            <button
              onClick={(ev) => {
                ev.stopPropagation()
                openEdit(row)
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] font-medium text-brand-600 transition-colors hover:bg-brand-50"
            >
              <PencilLine size={13} />
              Koreksi
            </button>
          )}
          {canApprove && (row.status === 'izin' || row.status === 'sakit') && row.approved !== true && (
            <>
              <button
                onClick={(ev) => {
                  ev.stopPropagation()
                  handleApprove(row, true)
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] font-medium text-ok-600 transition-colors hover:bg-ok-100"
              >
                <Check size={13} />
                Setujui
              </button>
              <button
                onClick={(ev) => {
                  ev.stopPropagation()
                  handleApprove(row, false)
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] font-medium text-danger-600 transition-colors hover:bg-danger-100"
              >
                <X size={13} />
                Tolak
              </button>
            </>
          )}
        </div>
      ),
    },
  ]

  const detailEmployee = detail ? employeeMap.get(detail.employeeId) : undefined

  const pendingApprovals = state.attendance
    .filter((a) => (a.status === 'izin' || a.status === 'sakit') && a.approved !== true && a.approved !== false)
    .sort((a, b) => b.date.localeCompare(a.date))

  return (
    <PageShell>
      <PageHeader
        title="Pemantauan Absensi"
        description="Rekap kehadiran, deteksi keterlambatan, dan koreksi data absensi oleh HR."
        actions={
          <>
            <Button variant="outline" icon={<Download size={15} />} onClick={handleExport}>
              Ekspor CSV
            </Button>
            <Button variant="secondary" onClick={resetFilters}>
              Reset filter
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard label="Total Hadir" value={counts.hadir} icon={CalendarCheck} tone="success" />
        <StatCard label="Terlambat" value={counts.terlambat} icon={Clock} tone="warning" />
        <StatCard label="Izin" value={counts.izin} icon={UserRound} tone="info" />
        <StatCard label="Sakit" value={counts.sakit} icon={UserRound} tone="violet" />
        <StatCard label="Alpha" value={counts.alpha} icon={AlertTriangle} tone="danger" />
      </div>

      {canApprove && pendingApprovals.length > 0 && (
        <Card className="mt-4">
          <CardHeader
            title="Persetujuan Tertunda"
            subtitle={`${pendingApprovals.length} pengajuan izin atau sakit menunggu persetujuan`}
          />
          <div className="mt-4 space-y-2">
            {pendingApprovals.slice(0, 6).map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-ink-200 bg-ink-50/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-ink-800">
                    {employeeMap.get(row.employeeId)?.name ?? row.employeeId}
                  </p>
                  <p className="text-[12px] text-ink-500">
                    {ATTENDANCE_LABEL[row.status]} · {formatDate(row.date)}
                    {row.note ? ` · ${row.note}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleApprove(row, false)}>
                    Tolak
                  </Button>
                  <Button size="sm" onClick={() => handleApprove(row, true)}>
                    Setujui
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="mt-4" padded={false}>
        <div className="grid gap-3 border-b border-ink-200 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Dari tanggal">
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="Sampai tanggal">
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
          <Field label="Departemen">
            <Select value={department} onChange={(e) => setDepartment(e.target.value)}>
              <option value="all">Semua departemen</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as AttendanceStatus | 'all')}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cari karyawan">
            <SearchInput value={query} onChange={setQuery} placeholder="Nama atau ID karyawan" />
          </Field>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : pageRows.length === 0 ? (
          <EmptyState
            icon={<Search size={18} />}
            title="Tidak ada data absensi"
            description="Tidak ada catatan yang cocok dengan filter yang dipilih. Coba ubah rentang tanggal atau reset filter."
            action={
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Reset filter
              </Button>
            }
          />
        ) : (
          <>
            <DataTable columns={columns} rows={pageRows} onRowClick={(row) => setDetail(row)} />
            <Pagination
              page={safePage}
              pageCount={pageCount}
              total={filtered.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}
      </Card>

      {/* Detail drawer */}
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title="Detail Absensi"
        description={detail ? `${detailEmployee?.name ?? detail.employeeId} · ${formatDate(detail.date)}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDetail(null)}>
              Tutup
            </Button>
            <Button
              icon={<PencilLine size={15} />}
              onClick={() => {
                if (detail) {
                  openEdit(detail)
                  setDetail(null)
                }
              }}
            >
              Koreksi Absensi
            </Button>
          </>
        }
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-[12px] border border-ink-200 bg-ink-50/60 p-3.5">
              <Avatar name={detailEmployee?.name ?? detail.employeeId} size="md" />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-ink-900">
                  {detailEmployee?.name ?? detail.employeeId}
                </p>
                <p className="truncate text-[12px] text-ink-500">
                  {detail.employeeId} · {detailEmployee?.department ?? '-'}
                </p>
              </div>
              <div className="ml-auto">
                <AttendanceBadge status={detail.status} />
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
              <div>
                <dt className="text-[12px] text-ink-400">Tanggal</dt>
                <dd className="text-[13px] font-medium text-ink-800">{formatDate(detail.date)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-400">Jam Masuk</dt>
                <dd className="text-[13px] font-medium text-ink-800">{formatTime(detail.checkIn)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-400">Jam Pulang</dt>
                <dd className="text-[13px] font-medium text-ink-800">
                  {detail.checkOut ? formatTime(detail.checkOut) : 'Belum checkout'}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-400">Durasi Kerja</dt>
                <dd className="text-[13px] font-medium text-ink-800">{formatDuration(detail.workMinutes)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-400">Lembur</dt>
                <dd className="text-[13px] font-medium text-ink-800">{formatDuration(detail.overtimeMinutes)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-ink-400">Lokasi</dt>
                <dd className="text-[13px] font-medium text-ink-800">{detail.location ?? '—'}</dd>
              </div>
            </dl>

            {detail.note && (
              <div className="rounded-[10px] bg-ink-50 p-3 ring-1 ring-ink-200">
                <p className="text-[12px] text-ink-400">Catatan</p>
                <p className="mt-0.5 text-[13px] text-ink-700">{detail.note}</p>
              </div>
            )}

            {detail.corrected && (
              <div className="rounded-[10px] bg-warn-100/60 p-3 ring-1 ring-warn-600/20">
                <p className="text-[12px] font-medium text-warn-600">Data telah dikoreksi oleh HR</p>
                <p className="mt-0.5 text-[12px] text-ink-600">
                  {detail.correctedBy} · {formatDateTime(detail.correctedAt ?? null)}
                </p>
              </div>
            )}

            <p className="text-[12px] leading-relaxed text-ink-400">
              Jam kerja standar {state.schedule.checkIn}–{state.schedule.checkOut} dengan istirahat{' '}
              {state.schedule.breakMinutes} menit. Check-in setelah {state.schedule.lateThreshold} ditandai terlambat.
            </p>
          </div>
        )}
      </Drawer>

      {/* Koreksi modal */}
      <Modal
        open={editing !== null && form !== null}
        onClose={() => {
          setEditing(null)
          setForm(null)
        }}
        title="Koreksi Absensi"
        description="Perubahan yang dilakukan HR tercatat pada jejak audit."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(null)
                setForm(null)
              }}
            >
              Batal
            </Button>
            <Button onClick={submitCorrection}>Simpan Koreksi</Button>
          </>
        }
      >
        {form && editing && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 rounded-[10px] bg-ink-50 px-3.5 py-2.5 ring-1 ring-ink-200">
              <Avatar name={employeeMap.get(editing.employeeId)?.name ?? editing.employeeId} size="sm" />
              <p className="text-[13px] text-ink-700">
                {employeeMap.get(editing.employeeId)?.name} · {formatDate(editing.date)}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Jam masuk" hint={`Waktu dinding Asia/Jakarta · ${formatDate(editing.date)}`}>
                <Input
                  type="time"
                  value={form.checkIn}
                  onChange={(e) => setForm({ ...form, checkIn: e.target.value })}
                />
              </Field>
              <Field label="Jam pulang" hint="Kosongkan bila belum checkout">
                <Input
                  type="time"
                  value={form.checkOut}
                  onChange={(e) => setForm({ ...form, checkOut: e.target.value })}
                />
              </Field>
            </div>

            <Field label="Status absensi">
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceStatus })}
              >
                {STATUS_OPTIONS.filter((s) => s.value !== 'all').map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Lokasi">
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Contoh: Kantor Pusat - Lt. 3"
              />
            </Field>

            <Field label="Catatan koreksi">
              <Textarea
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="Alasan koreksi absensi"
              />
            </Field>

            {formError && (
              <div className="flex items-start gap-2 rounded-[10px] bg-danger-100/60 p-3 text-[12.5px] text-danger-600 ring-1 ring-danger-600/20">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                {formError}
              </div>
            )}
          </div>
        )}
      </Modal>

      <p className="mt-4 flex items-center gap-1.5 text-[12px] text-ink-400">
        <X size={12} />
        Data absensi pada lingkungan demo ini menggunakan data simulasi dan tersimpan di server basis data.
      </p>
    </PageShell>
  )
}
