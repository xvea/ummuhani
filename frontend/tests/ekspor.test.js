import { describe, expect, it } from 'vitest'
import { crc32, susunCsv, susunXlsx, susunZip } from '@/lib/ekspor'
import { hitungStatus, KOLOM_EKSPOR, saringAntrian, siaranBerlaku, tulisanDokter } from '@/lib/manajemen-antrian'

const enc = new TextEncoder()
const dec = new TextDecoder()

// Membaca isi ZIP tanpa kompresi: nama berkas → teks.
function bacaZip(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const isi = {}
  let i = 0
  while (view.getUint32(i, true) === 0x04034b50) {
    const crc = view.getUint32(i + 14, true)
    const besar = view.getUint32(i + 18, true)
    const panjangNama = view.getUint16(i + 26, true)
    const nama = dec.decode(data.slice(i + 30, i + 30 + panjangNama))
    const awal = i + 30 + panjangNama
    const bagian = data.slice(awal, awal + besar)
    expect(crc32(bagian)).toBe(crc)
    isi[nama] = dec.decode(bagian)
    i = awal + besar
  }
  return isi
}

describe('ekspor', () => {
  it('crc32 sesuai nilai acuan', () => {
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926)
  })

  it('ZIP punya penutup direktori pusat dengan jumlah berkas benar', () => {
    const zip = susunZip([
      { nama: 'a.txt', isi: 'satu' },
      { nama: 'b/ç.txt', isi: 'dua' },
    ])
    const view = new DataView(zip.buffer)
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50)
    expect(view.getUint16(zip.length - 12, true)).toBe(2)
    expect(bacaZip(zip)).toEqual({ 'a.txt': 'satu', 'b/ç.txt': 'dua' })
  })

  it('CSV: BOM, semua sel dikutip, kutip digandakan, teks rumus diamankan', () => {
    const kolom = [
      { judul: 'Nama', ambil: (b) => b.nama },
      { judul: 'Angka', ambil: (b) => b.angka },
    ]
    const csv = susunCsv(kolom, [{ nama: '=HYPERLINK("x")', angka: 3 }, { nama: 'Ani; "A"\nB', angka: null }])
    expect(csv.startsWith('﻿"Nama","Angka"\r\n')).toBe(true)
    expect(csv).toContain(`"'=HYPERLINK(""x"")","3"`)
    expect(csv).toContain('"Ani; ""A""\nB",""')
  })

  it('XLSX berisi lembar kerja dengan judul, kepala tebal, teks di-escape, angka tetap angka', () => {
    const kolom = [
      { judul: 'Nama', ambil: (b) => b.nama },
      { judul: 'Jumlah', ambil: (b) => b.jumlah },
    ]
    const isi = bacaZip(susunXlsx(kolom, [{ nama: 'A & <B>\u0001', jumlah: 7 }], { judul: 'Rekap', namaLembar: 'Rekap 1/12' }))
    expect(Object.keys(isi)).toEqual(
      expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/styles.xml'])
    )
    const lembar = isi['xl/worksheets/sheet1.xml']
    expect(lembar).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Rekap</t>')
    expect(lembar).toContain('<c r="B2" s="1" t="inlineStr"><is><t xml:space="preserve">Jumlah</t>')
    expect(lembar).toContain('A &amp; &lt;B&gt;</t>')
    expect(lembar).toContain('<c r="B3"><v>7</v></c>')
    expect(isi['xl/workbook.xml']).toContain('name="Rekap 1 12"')
  })
})

describe('manajemen-antrian', () => {
  const rows = [
    { noindex: 3, tiketreg: 'B-001', poli: 'ANAK', jenisantrian: 'UMUM', status_pendaftaran: 'cancelled' },
    { noindex: 1, tiketreg: 'A-001', poli: 'UMUM', jenisantrian: 'BPJS', status_pendaftaran: 'waiting', norm: '000123', pasien: { nama: 'Siti' } },
    { noindex: 2, tiketreg: 'A-002', poli: 'UMUM', jenisantrian: 'BPJS', status_pendaftaran: 'skipped' },
  ]

  it('urutan mengikuti urutan ambil tiket', () => {
    expect(saringAntrian(rows).map((r) => r.tiketreg)).toEqual(['A-001', 'A-002', 'B-001'])
    expect(saringAntrian(rows, { urutan: 'desc' }).map((r) => r.tiketreg)).toEqual(['B-001', 'A-002', 'A-001'])
  })

  it('filter penjamin Umum, status Dilewati/Batal, cari No RM dan nama', () => {
    expect(saringAntrian(rows, { penjamin: 'Umum' }).map((r) => r.tiketreg)).toEqual(['B-001'])
    expect(saringAntrian(rows, { status: 'skipped' }).map((r) => r.tiketreg)).toEqual(['A-002', 'B-001'])
    expect(saringAntrian(rows, { cari: '001' }).map((r) => r.tiketreg)).toEqual(['A-001', 'B-001'])
    expect(saringAntrian(rows, { cari: '000123' }).map((r) => r.tiketreg)).toEqual(['A-001'])
    expect(saringAntrian(rows, { cari: 'sit' }).map((r) => r.tiketreg)).toEqual(['A-001'])
  })

  it('hitungan status menggabungkan Dilewati dan Batal', () => {
    expect(hitungStatus(rows)).toEqual({ all: 3, waiting: 1, called: 0, done: 0, skipped: 2 })
  })

  it('siaran hanya berlaku untuk tanggal hari ini', () => {
    expect(siaranBerlaku('2026-12-02', '2026-12-02')).toBe(true)
    expect(siaranBerlaku('2026-12-01', '2026-12-02')).toBe(false)
    expect(siaranBerlaku('', '2026-12-02')).toBe(false)
  })

  it('dokter: nama dokter, dokter jaga bila sudah didaftarkan tanpa dokter, strip bila belum', () => {
    expect(tulisanDokter({ dokterRef: { namadokter: 'dr. A' } })).toBe('dr. A')
    expect(tulisanDokter({ norm: '000001' })).toBe('Dokter jaga poliklinik')
    expect(tulisanDokter({})).toBe('–')
  })

  it('kolom ekspor memakai jam Jakarta dan status Indonesia', () => {
    const baris = {
      tiketreg: 'A-001',
      tanggalberobat: '2026-12-02T00:00:00.000Z',
      status_pendaftaran: 'done',
      loket: 3,
      jumlah_lewati: 1,
      task: { task1: '2026-12-02T01:02:03.000Z', task2: '2026-12-02T01:10:00.000Z', task3: '2026-12-02T01:15:30.000Z' },
    }
    const nilai = Object.fromEntries(KOLOM_EKSPOR.map((k) => [k.judul, k.ambil(baris)]))
    expect(nilai).toMatchObject({
      Tanggal: '2026-12-02',
      Status: 'Selesai',
      Loket: 'Loket 03',
      'Jam Ambil Tiket': '08:02:03',
      'Jam Dipanggil': '08:10:00',
      'Jam Selesai di Loket': '08:15:30',
      'Jumlah Dilewati': 1,
      Penjamin: 'Umum',
    })
  })
})
