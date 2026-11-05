import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Employee, PayrollLine, PayrollRun } from '@/types'
import { formatDate, formatIDR, monthLabel } from '@/lib/format'

export interface PayslipData {
  company: { name: string; address: string; city: string; phone: string; email: string; logo?: string | null }
  employee: Employee
  line: PayrollLine
  period: string
  paymentDate: string
  run: PayrollRun
}

function addHeader(doc: jsPDF, data: PayslipData) {
  const w = doc.internal.pageSize.getWidth()

  doc.setFillColor(11, 18, 32)
  doc.rect(0, 0, w, 34, 'F')

  if (data.company.logo) {
    try {
      const format = data.company.logo.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG'
      doc.addImage(data.company.logo, format, 14, 8, 18, 18)
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(15)
      doc.text(data.company.name, 36, 16)
    } catch {
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(15)
      doc.text(data.company.name, 14, 16)
    }
  } else {
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(15)
    doc.text(data.company.name, 14, 16)
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(190, 200, 220)
  doc.text(data.company.address, 14, 21.5)
  doc.text(`${data.company.city} · Telp ${data.company.phone}`, 14, 26)
  doc.text(data.company.email, 14, 30.5)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(255, 255, 255)
  doc.text('SLIP GAJI', w - 14, 17, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(190, 200, 220)
  doc.text(`Periode ${monthLabel(data.period)}`, w - 14, 22.5, { align: 'right' })

  doc.setDrawColor(226, 232, 240)
  doc.setLineWidth(0.4)
  doc.line(14, 40, w - 14, 40)
}

function sectionLabel(doc: jsPDF, label: string, y: number) {
  doc.setFillColor(241, 245, 251)
  doc.roundedRect(14, y - 4.5, 84, 7, 1.2, 1.2, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(59, 75, 107)
  doc.text(label.toUpperCase(), 17, y)
}

export function buildPayslipPdf(data: PayslipData): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  const right = w - 14

  addHeader(doc, data)

  let y = 50

  // Informasi karyawan
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(59, 75, 107)
  doc.text('INFORMASI KARYAWAN', 14, y)
  y += 6

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(19, 28, 51)

  const info: [string, string][] = [
    ['ID Karyawan', data.employee.id],
    ['Nama Lengkap', data.employee.name],
    ['Departemen', data.employee.department],
    ['Jabatan', data.employee.position],
    ['Status', data.employee.employmentType],
    ['Tanggal Masuk', formatDate(data.employee.joinDate)],
  ]

  info.forEach((row, i) => {
    const col = i % 2
    const line = Math.floor(i / 2)
    const x = 14 + col * 90
    const ly = y + line * 10
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(120, 133, 158)
    doc.setFontSize(8)
    doc.text(row[0], x, ly)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(19, 28, 51)
    doc.setFontSize(9)
    doc.text(row[1], x, ly + 4)
  })
  y += Math.ceil(info.length / 2) * 10 + 6

  // Tabel pendapatan
  sectionLabel(doc, 'Pendapatan', y)
  y += 4

  const incomeRows: [string, string][] = [
    ['Gaji Pokok', formatIDR(data.line.basicSalary)],
    ...data.line.allowances.map((a): [string, string] => [a.label, formatIDR(a.amount)]),
    [`Lembur (${String(data.line.overtimeHours).replace('.', ',')} jam)`, formatIDR(data.line.overtimeAmount)],
  ]
  if (data.line.bonus > 0) incomeRows.push(['Bonus', formatIDR(data.line.bonus)])

  const incomeHeight = incomeRows.length * 6 + 8
  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14 },
    theme: 'plain',
    body: incomeRows.map((r) => [r[0], r[1]]),
    styles: { fontSize: 9, cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 } },
    columnStyles: { 0: { cellWidth: 120 }, 1: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (d) => {
      if (d.section === 'body') {
        d.cell.styles.textColor = [19, 28, 51]
        d.cell.styles.fillColor = d.row.index % 2 === 0 ? [250, 251, 253] : [255, 255, 255]
      }
    },
  })

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6

  // Tabel potongan
  sectionLabel(doc, 'Potongan', y)
  y += 4

  if (data.line.deductions.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(120, 133, 158)
    doc.text('Tidak ada potongan', 16, y + 4)
    y += 10
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14 },
      theme: 'plain',
      body: data.line.deductions.map((d): [string, string] => [d.label, `-${formatIDR(d.amount)}`]),
      styles: { fontSize: 9, cellPadding: { top: 1.4, bottom: 1.4, left: 2, right: 2 } },
      columnStyles: { 0: { cellWidth: 120 }, 1: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: (d) => {
        if (d.section === 'body') {
          d.cell.styles.textColor = [220, 38, 38]
          d.cell.styles.fillColor = d.row.index % 2 === 0 ? [254, 242, 242] : [255, 255, 255]
        }
      },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
  }

  void incomeHeight

  // Ringkasan
  const boxTop = y
  const boxH = 46
  doc.setDrawColor(226, 232, 240)
  doc.setLineWidth(0.4)
  doc.roundedRect(14, boxTop, right - 14, boxH, 2, 2, 'S')

  const rows: [string, string, boolean][] = [
    ['Gaji Kotor (Gross)', formatIDR(data.line.gross), false],
    ['Total Potongan', `-${formatIDR(data.line.deductions.reduce((s, d) => s + d.amount, 0))}`, false],
    ['Gaji Bersih (Net)', formatIDR(data.line.net), true],
  ]

  rows.forEach((r, i) => {
    const ry = boxTop + 11 + i * 12
    doc.setFont('helvetica', i === 2 ? 'bold' : 'normal')
    doc.setFontSize(i === 2 ? 10.5 : 9.5)
    doc.setTextColor(i === 2 ? 11 : 100, i === 2 ? 18 : 120, i === 2 ? 32 : 154)
    doc.text(r[0], 20, ry)
    doc.setTextColor(i === 2 ? 37 : 100, i === 2 ? 99 : 120, i === 2 ? 235 : 154)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(i === 2 ? 12 : 10)
    doc.text(r[1], right - 20, ry, { align: 'right' })
  })

  y = boxTop + boxH + 14

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(120, 133, 158)
  doc.text(`Tanggal pembayaran: ${formatDate(data.paymentDate)}`, 14, y)
  doc.text(`Status penggajian: ${data.run.status === 'paid' ? 'Sudah dibayar' : data.run.status}`, 14, y + 5)

  // Tanda tangan
  const signY = y + 26
  doc.setTextColor(19, 28, 51)
  doc.setFontSize(8.5)
  doc.text('Dibuat oleh,', 14, signY)
  doc.text(data.run.processedBy ?? 'HR / Admin', 14, signY + 16)
  doc.text('Disetujui oleh,', right - 90, signY)
  doc.text('Direktur', right - 90, signY + 16)

  // Footer demo
  const pageH = doc.internal.pageSize.getHeight()
  doc.setDrawColor(226, 232, 240)
  doc.line(14, pageH - 18, right, pageH - 18)
  doc.setFontSize(7.5)
  doc.setTextColor(160, 170, 190)
  doc.text(
    'Dokumen ini dihasilkan dari lingkungan demonstrasi BAutomate HRIS Lite. Seluruh data bersifat fiktif.',
    14,
    pageH - 13,
  )
  doc.text('Powered by BAutomate', right, pageH - 13, { align: 'right' })

  return doc
}

export function downloadPayslipPdf(data: PayslipData) {
  const doc = buildPayslipPdf(data)
  doc.save(`slip-gaji-${data.employee.id}-${data.period}.pdf`)
}
