import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Download,
  Eye,
  Pencil,
  Plus,
  UserMinus,
  UserCheck,
  Users,
  UserX,
  Building2,
  CalendarDays,
  Wallet,
} from 'lucide-react'
import type { Department, Employee, EmploymentType } from '@/types'
import { useApp } from '@/store/AppContext'
import { formatDate, formatIDR, maskBankAccount } from '@/lib/format'
import { toast } from '@/lib/toast'
import { downloadCsv } from '@/lib/csv'
import { Badge, Button, Card, EmptyState, Field, Input, SearchInput, Select, Skeleton, Textarea } from '@/components/ui/Primitives'
import { DataTable, Pagination, type Column } from '@/components/ui/DataTable'
import { Avatar, PageHeader, StatCard } from '@/components/ui/Display'
import { ConfirmDialog, Drawer, Modal } from '@/components/ui/Overlay'
import { PageShell } from '@/components/layout/Sidebar'

const DEPARTMENTS: Department[] = [
  'Management',
  'HR & Administration',
  'Finance',
  'IT',
  'Marketing',
  'Sales',
  'Operations',
]

const EMPLOYMENT_TYPES: EmploymentType[] = ['Tetap', 'Kontrak', 'Magang']

const DAY_LABELS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

interface FormState {
  name: string
  position: string
  department: Department
  email: string
  phone: string
  joinDate: string
  basicSalary: string
  employmentType: EmploymentType
  bankName: string
  bankAccount: string
  gender: 'L' | 'P'
  address: string
}

type FormErrors = Partial<Record<keyof FormState, string>>

const EMPTY_FORM: FormState = {
  name: '',
  position: '',
  department: 'Operations',
  email: '',
  phone: '',
  joinDate: '',
  basicSalary: '',
  employmentType: 'Tetap',
  bankName: '',
  bankAccount: '',
  gender: 'L',
  address: '',
}

function toForm(emp: Employee): FormState {
  return {
    name: emp.name,
    position: emp.position,
    department: emp.department,
    email: emp.email,
    phone: emp.phone,
    joinDate: emp.joinDate,
    basicSalary: String(emp.basicSalary),
    employmentType: emp.employmentType,
    bankName: emp.bankName,
    bankAccount: emp.bankAccount,
    gender: emp.gender,
    address: emp.address,
  }
}

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {}
  if (!form.name.trim()) errors.name = 'Nama lengkap wajib diisi'
  else if (form.name.trim().length < 3) errors.name = 'Nama minimal 3 karakter'

  if (!form.position.trim()) errors.position = 'Jabatan wajib diisi'

  if (!form.email.trim()) errors.email = 'Email wajib diisi'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Format email tidak valid'

  const digits = form.phone.replace(/\D/g, '')
  if (!form.phone.trim()) errors.phone = 'Nomor telepon wajib diisi'
  else if (digits.length < 9 || digits.length > 15) errors.phone = 'Nomor telepon tidak valid'

  if (!form.joinDate) errors.joinDate = 'Tanggal masuk wajib diisi'
  else if (form.joinDate > new Date().toISOString().slice(0, 10)) errors.joinDate = 'Tanggal masuk tidak boleh di masa depan'

  const salary = Number(form.basicSalary)
  if (!form.basicSalary.trim()) errors.basicSalary = 'Gaji pokok wajib diisi'
  else if (!Number.isFinite(salary) || salary <= 0) errors.basicSalary = 'Gaji pokok harus berupa angka lebih dari 0'

  if (form.bankAccount && !/^\d{6,20}$/.test(form.bankAccount.replace(/\s/g, '')))
    errors.bankAccount = 'Nomor rekening hanya boleh berisi angka'

  return errors
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-ink-100 py-2.5 last:border-0">
      <span className="shrink-0 text-[12.5px] text-ink-500">{label}</span>
      <span className="text-right text-[13px] font-medium text-ink-800">{value}</span>
    </div>
  )
}

export default function KaryawanPage() {
  const { state, currentUser, addEmployee, updateEmployee, deactivateEmployee, reactivateEmployee } = useApp()
  const canManage = currentUser.role === 'admin'
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [dept, setDept] = useState<'all' | Department>('all')
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Employee | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors] = useState<FormErrors>({})
  const [saving, setSaving] = useState(false)

  const [detail, setDetail] = useState<Employee | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<Employee | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setLoading(false), 250)
    return () => window.clearTimeout(t)
  }, [])

  const employees = state.employees

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter((e) => {
      if (dept !== 'all' && e.department !== dept) return false
      if (status !== 'all' && e.status !== status) return false
      if (!q) return true
      return e.name.toLowerCase().includes(q) || e.id.toLowerCase().includes(q)
    })
  }, [employees, search, dept, status])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [search, dept, status, pageSize])

  const counts = useMemo(() => {
    const active = employees.filter((e) => e.status === 'active').length
    const byDept = DEPARTMENTS.map((d) => ({
      department: d,
      count: employees.filter((e) => e.department === d && e.status === 'active').length,
    }))
    return { total: employees.length, active, inactive: employees.length - active, byDept }
  }, [employees])

  const openCreate = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setErrors({})
    setFormOpen(true)
  }

  const openEdit = (emp: Employee) => {
    setEditing(emp)
    setForm(toForm(emp))
    setErrors({})
    setFormOpen(true)
  }

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const handleSubmit = () => {
    const found = validate(form)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      toast('Data belum lengkap', 'Periksa kembali field yang ditandai merah.', 'error')
      return
    }

    setSaving(true)
    window.setTimeout(() => {
      const payload = {
        name: form.name.trim(),
        position: form.position.trim(),
        department: form.department,
        email: form.email.trim(),
        phone: form.phone.trim(),
        joinDate: form.joinDate,
        basicSalary: Number(form.basicSalary),
        allowances: editing ? editing.allowances : [],
        bankAccount: form.bankAccount.replace(/\s/g, ''),
        bankName: form.bankName.trim() || '-',
        gender: form.gender,
        address: form.address.trim() || '-',
        status: editing ? editing.status : ('active' as const),
        employmentType: form.employmentType,
        photoSeed: editing ? editing.photoSeed : `EMP-${employees.length + 1}`,
      }

      if (editing) {
        updateEmployee(editing.id, payload)
        toast('Karyawan diperbarui', `${payload.name} berhasil disimpan.`)
      } else {
        addEmployee(payload)
        toast('Karyawan ditambahkan', `${payload.name} berhasil ditambahkan ke data karyawan.`)
      }

      setSaving(false)
      setFormOpen(false)
    }, 350)
  }

  const confirmDeactivate = () => {
    if (!deactivateTarget) return
    deactivateEmployee(deactivateTarget.id)
    toast('Karyawan dinonaktifkan', `${deactivateTarget.name} tidak lagi muncul pada daftar karyawan aktif.`)
    setDeactivateTarget(null)
    if (detail?.id === deactivateTarget.id) setDetail(null)
  }

  const handleReactivate = (emp: Employee) => {
    reactivateEmployee(emp.id)
    toast('Karyawan diaktifkan', `${emp.name} kembali berstatus aktif.`)
  }

  const handleExport = () => {
    if (!filtered.length) {
      toast('Tidak ada data', 'Tidak ada data yang cocok untuk diekspor.', 'error')
      return
    }
    const header = [
      'ID Karyawan',
      'Nama',
      'Jabatan',
      'Departemen',
      'Email',
      'No. Telepon',
      'Status',
      'Jenis Kontrak',
      'Tanggal Masuk',
      'Gaji Pokok',
    ]
    const rows = filtered.map((e) => [
      e.id,
      e.name,
      e.position,
      e.department,
      e.email,
      e.phone,
      e.status === 'active' ? 'Aktif' : 'Tidak Aktif',
      e.employmentType,
      formatDate(e.joinDate),
      e.basicSalary,
    ])
    downloadCsv(`data-karyawan-${new Date().toISOString().slice(0, 10)}`, [header, ...rows])
    toast('Ekspor selesai', `${filtered.length} baris data karyawan diunduh sebagai CSV.`)
  }

  const columns: Column<Employee>[] = [
    {
      key: 'id',
      header: 'ID Karyawan',
      render: (e) => <span className="font-medium text-ink-500 tabular">{e.id}</span>,
    },
    {
      key: 'name',
      header: 'Nama Karyawan',
      render: (e) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={e.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink-900">{e.name}</p>
            <p className="truncate text-[12px] text-ink-400">{e.employmentType}</p>
          </div>
        </div>
      ),
    },
    { key: 'position', header: 'Jabatan', render: (e) => <span className="text-ink-700">{e.position}</span> },
    { key: 'department', header: 'Departemen', render: (e) => <span className="text-ink-600">{e.department}</span> },
    {
      key: 'email',
      header: 'Email',
      render: (e) => <span className="text-ink-500">{e.email}</span>,
    },
    {
      key: 'phone',
      header: 'Nomor Telepon',
      render: (e) => <span className="tabular text-ink-600">{e.phone}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (e) => (
        <Badge tone={e.status === 'active' ? 'success' : 'neutral'} dot>
          {e.status === 'active' ? 'Aktif' : 'Tidak Aktif'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (e) => (
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={(ev) => {
              ev.stopPropagation()
              setDetail(e)
            }}
            className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700"
            title="Lihat detail"
            aria-label={`Lihat detail ${e.name}`}
          >
            <Eye size={16} />
          </button>
          {canManage && (
            <button
              onClick={(ev) => {
                ev.stopPropagation()
                openEdit(e)
              }}
              className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-700"
              title="Ubah data"
              aria-label={`Ubah data ${e.name}`}
            >
              <Pencil size={16} />
            </button>
          )}
          {canManage && (e.status === 'active' ? (
            <button
              onClick={(ev) => {
                ev.stopPropagation()
                setDeactivateTarget(e)
              }}
              className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-danger-100 hover:text-danger-600"
              title="Nonaktifkan"
              aria-label={`Nonaktifkan ${e.name}`}
            >
              <UserMinus size={16} />
            </button>
          ) : (
            <button
              onClick={(ev) => {
                ev.stopPropagation()
                handleReactivate(e)
              }}
              className="rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ok-100 hover:text-ok-600"
              title="Aktifkan kembali"
              aria-label={`Aktifkan ${e.name}`}
            >
              <UserCheck size={16} />
            </button>
          ))}
        </div>
      ),
    },
  ]

  if (loading) {
    return (
      <PageShell>
        <PageHeader title="Karyawan" description="Memuat data karyawan..." />
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[86px] rounded-[12px]" />
          ))}
        </div>
        <Card>
          <div className="space-y-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        </Card>
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        title="Karyawan"
        description={`${counts.total} karyawan tercatat · ${counts.active} aktif · ${counts.inactive} tidak aktif`}
        actions={
          <>
            <Button variant="outline" icon={<Download size={15} />} onClick={handleExport}>
                Ekspor CSV
            </Button>
            {canManage && (
              <Button icon={<Plus size={16} />} onClick={openCreate}>
                Tambah Karyawan
              </Button>
            )}
          </>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Karyawan"
          value={counts.total}
          hint="Seluruh karyawan terdaftar"
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Karyawan Aktif"
          value={counts.active}
          hint="Aktif dalam periode penggajian"
          icon={UserCheck}
          tone="success"
        />
        <StatCard
          label="Tidak Aktif"
          value={counts.inactive}
          hint="Sudah dinonaktifkan HR"
          icon={UserX}
          tone="danger"
        />
        <StatCard
          label="Departemen"
          value={counts.byDept.filter((d) => d.count > 0).length}
          hint={`${counts.byDept.reduce((s, d) => s + d.count, 0)} karyawan aktif tersebar`}
          icon={Building2}
          tone="violet"
        />
      </div>

      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ink-200 p-4 lg:flex-row lg:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Cari nama atau ID karyawan..."
            className="w-full lg:max-w-xs"
          />
          <div className="flex flex-col gap-3 sm:flex-row">
            <Select
              value={dept}
              onChange={(e) => setDept(e.target.value as 'all' | Department)}
              className="w-full sm:w-52"
            >
              <option value="all">Semua departemen</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d} ({counts.byDept.find((x) => x.department === d)?.count ?? 0})
                </option>
              ))}
            </Select>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'all' | 'active' | 'inactive')}
              className="w-full sm:w-44"
            >
              <option value="all">Semua status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Tidak Aktif</option>
            </Select>
          </div>
          <div className="ml-auto hidden text-[12.5px] text-ink-500 lg:block">
            {filtered.length} data cocok
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={pageRows}
          onRowClick={(e) => setDetail(e)}
          empty={
            <EmptyState
              icon={<Users size={20} />}
              title="Data karyawan tidak ditemukan"
              description="Coba ubah kata kunci pencarian atau filter yang dipilih."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('')
                    setDept('all')
                    setStatus('all')
                  }}
                >
                  Reset filter
                </Button>
              }
            />
          }
        />

        {filtered.length > 0 && (
          <Pagination
            page={currentPage}
            pageCount={pageCount}
            total={filtered.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </Card>

      <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
        {counts.byDept.map((d) => (
          <div
            key={d.department}
            className="rounded-[12px] border border-ink-200 bg-white px-3.5 py-3 shadow-[var(--shadow-card)]"
          >
            <p className="truncate text-[12px] text-ink-500">{d.department}</p>
            <p className="mt-0.5 text-[18px] font-semibold text-ink-900 tabular">{d.count}</p>
          </div>
        ))}
      </div>

      {/* ------------------------------ Form modal ------------------------------ */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Ubah Data Karyawan' : 'Tambah Karyawan'}
        description={
          editing
            ? `Perbarui informasi ${editing.name}. Perubahan akan tercatat pada log audit.`
            : 'Lengkapi data karyawan baru. Field bertanda bintang wajib diisi.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button onClick={handleSubmit} loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Tambah Karyawan'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Lengkap" required error={errors.name} className="sm:col-span-2">
            <Input
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              placeholder="Contoh: Budi Santoso"
              invalid={!!errors.name}
            />
          </Field>

          <Field label="Jabatan" required error={errors.position}>
            <Input
              value={form.position}
              onChange={(e) => setField('position', e.target.value)}
              placeholder="Contoh: Operations Supervisor"
              invalid={!!errors.position}
            />
          </Field>

          <Field label="Departemen" required>
            <Select
              value={form.department}
              onChange={(e) => setField('department', e.target.value as Department)}
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Email" required error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              placeholder="nama@perusahaan.co.id"
              invalid={!!errors.email}
            />
          </Field>

          <Field label="Nomor Telepon" required error={errors.phone}>
            <Input
              value={form.phone}
              onChange={(e) => setField('phone', e.target.value)}
              placeholder="08xxxxxxxxxx"
              invalid={!!errors.phone}
            />
          </Field>

          <Field label="Tanggal Masuk" required error={errors.joinDate}>
            <Input
              type="date"
              value={form.joinDate}
              onChange={(e) => setField('joinDate', e.target.value)}
              invalid={!!errors.joinDate}
            />
          </Field>

          <Field label="Jenis Kontrak">
            <Select
              value={form.employmentType}
              onChange={(e) => setField('employmentType', e.target.value as EmploymentType)}
            >
              {EMPLOYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Gaji Pokok"
            required
            error={errors.basicSalary}
            hint="Nilai dalam Rupiah, belum termasuk tunjangan."
          >
            <Input
              type="number"
              min={0}
              value={form.basicSalary}
              onChange={(e) => setField('basicSalary', e.target.value)}
              placeholder="10000000"
              invalid={!!errors.basicSalary}
            />
          </Field>

          <Field label="Jenis Kelamin">
            <Select value={form.gender} onChange={(e) => setField('gender', e.target.value as 'L' | 'P')}>
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </Select>
          </Field>

          <Field label="Nama Bank">
            <Input
              value={form.bankName}
              onChange={(e) => setField('bankName', e.target.value)}
              placeholder="Contoh: BCA"
            />
          </Field>

          <Field label="Nomor Rekening" error={errors.bankAccount}>
            <Input
              value={form.bankAccount}
              onChange={(e) => setField('bankAccount', e.target.value)}
              placeholder="1234567890"
              invalid={!!errors.bankAccount}
            />
          </Field>

          <Field label="Alamat" className="sm:col-span-2">
            <Textarea
              value={form.address}
              onChange={(e) => setField('address', e.target.value)}
              placeholder="Alamat lengkap karyawan"
            />
          </Field>
        </div>
      </Modal>

      {/* ------------------------------ Detail drawer ---------------------------- */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        title="Detail Karyawan"
        description={detail ? `${detail.id} · ${detail.position}` : undefined}
        footer={
          detail && (
            <>
              <Button variant="outline" onClick={() => setDetail(null)}>
                Tutup
              </Button>
              {canManage && (
                <Button icon={<Pencil size={15} />} onClick={() => openEdit(detail)}>
                  Ubah Data
                </Button>
              )}
            </>
          )
        }
      >
        {detail && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar name={detail.name} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-[17px] font-semibold text-ink-900">{detail.name}</p>
                <p className="truncate text-[13px] text-ink-500">{detail.position}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone={detail.status === 'active' ? 'success' : 'neutral'} dot>
                    {detail.status === 'active' ? 'Aktif' : 'Tidak Aktif'}
                  </Badge>
                  <Badge tone="brand">{detail.department}</Badge>
                </div>
              </div>
            </div>

            <div className="rounded-[12px] border border-ink-200 bg-ink-50/60 px-4 py-1">
              <DetailRow label="ID Karyawan" value={detail.id} />
              <DetailRow label="Email" value={detail.email} />
              <DetailRow label="Nomor Telepon" value={detail.phone} />
              <DetailRow label="Departemen" value={detail.department} />
              <DetailRow label="Jabatan" value={detail.position} />
              <DetailRow label="Tanggal Masuk" value={formatDate(detail.joinDate)} />
              <DetailRow label="Status" value={detail.status === 'active' ? 'Aktif' : 'Tidak Aktif'} />
              <DetailRow label="Jenis Kontrak" value={detail.employmentType} />
              <DetailRow label="Jenis Kelamin" value={detail.gender === 'L' ? 'Laki-laki' : 'Perempuan'} />
              <DetailRow label="Alamat" value={detail.address} />
            </div>

            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-800">Informasi Gaji</p>
              <div className="rounded-[12px] border border-ink-200 px-4 py-1">
                <DetailRow
                  label="Gaji Pokok"
                  value={<span className="tabular">{formatIDR(detail.basicSalary)}</span>}
                />
                {detail.allowances.length === 0 ? (
                  <DetailRow label="Tunjangan Tetap" value="Tidak ada" />
                ) : (
                  detail.allowances.map((a) => (
                    <DetailRow
                      key={a.label}
                      label={a.label}
                      value={<span className="tabular">{formatIDR(a.amount)}</span>}
                    />
                  ))
                )}
                <DetailRow
                  label="Total Gaji Pokok + Tunjangan"
                  value={
                    <span className="tabular">
                      {formatIDR(
                        detail.basicSalary + detail.allowances.reduce((s, a) => s + a.amount, 0),
                      )}
                    </span>
                  }
                />
              </div>
            </div>

            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-800">Rekening Bank</p>
              <div className="rounded-[12px] border border-ink-200 px-4 py-1">
                <DetailRow label="Nama Bank" value={detail.bankName} />
                <DetailRow label="Nomor Rekening" value={<span className="tabular">{maskBankAccount(detail.bankAccount)}</span>} />
              </div>
              <p className="mt-1.5 text-[11.5px] text-ink-400">
                Nomor rekening ditampilkan ter-mask untuk menjaga keamanan data.
              </p>
            </div>

            <div>
              <p className="mb-2 text-[13px] font-semibold text-ink-800">Jadwal Kerja</p>
              <div className="rounded-[12px] border border-ink-200 px-4 py-1">
                <DetailRow
                  label="Hari Kerja"
                  value={state.schedule.workingDays.map((d) => DAY_LABELS[d]).join(', ')}
                />
                <DetailRow
                  label="Jam Masuk / Pulang"
                  value={`${state.schedule.checkIn} - ${state.schedule.checkOut}`}
                />
                <DetailRow label="Batas Terlambat" value={state.schedule.lateThreshold} />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                icon={<CalendarDays size={15} />}
                onClick={() => {
                  setDetail(null)
                  navigate('/absensi')
                }}
              >
                Lihat Absensi
              </Button>
              <Button
                variant="outline"
                icon={<Wallet size={15} />}
                onClick={() => {
                  setDetail(null)
                  navigate('/payroll')
                }}
              >
                Lihat Slip Gaji
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={confirmDeactivate}
        title="Nonaktifkan karyawan?"
        message={
          deactivateTarget ? (
            <>
              <span className="font-semibold text-ink-800">{deactivateTarget.name}</span> ({deactivateTarget.id})
              akan dinonaktifkan dan tidak lagi dihitung pada penggajian periode berikutnya.
              <br />
              <br />
              Tindakan ini dicatat pada log audit dan dapat dibatalkan kembali dari daftar karyawan.
            </>
          ) : null
        }
        confirmLabel="Nonaktifkan"
        tone="danger"
      />
    </PageShell>
  )
}
