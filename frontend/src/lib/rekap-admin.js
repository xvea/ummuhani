// Rekap Antrian Admin (Chat 11, FR-08, AD #11): filter rentang tanggal/poli/status, waktu tunggu (task1 → task2),
// durasi layanan loket (task2 → task3), dilewati & batal, kepatuhan target layanan, ekspor Excel dan cetak A4.

import { formatLoket } from '@/components/dashboard/menu'
import { formatTanggalIndonesia } from '@/lib/bukti-pendaftaran'
import { LABEL_STATUS, tanggalJakarta } from '@/lib/manajemen-antrian'
import { targetPelayananDetik } from '@/lib/pelayanan'

export const FILTER_AWAL = Object.freeze({ mulai: '', selesai: '', poli: '', status: '' })

export function filterHariIni(hariIni = tanggalJakarta()) {
  return { ...FILTER_AWAL, mulai: hariIni, selesai: hariIni }
}

export function periksaFilter(filter) {
  if (!filter.mulai || !filter.selesai) return 'Tanggal mulai dan tanggal selesai wajib diisi'
  if (filter.selesai < filter.mulai) return 'Tanggal selesai tidak boleh sebelum tanggal mulai'
  const hari = (new Date(filter.selesai) - new Date(filter.mulai)) / 86400000 + 1
  if (hari > 92) return 'Rentang tanggal maksimal 92 hari'
  return ''
}

export function paramFilter(filter) {
  const p = { tanggal_mulai: filter.mulai, tanggal_selesai: filter.selesai }
  if (filter.poli) p.poli = filter.poli
  if (filter.status) p.status = filter.status
  return p
}

// Durasi detik → "11m 42s" (ringkas, seperti Figma) atau "–".
export function durasiRingkas(detik) {
  if (detik === null || detik === undefined || !Number.isFinite(Number(detik))) return '–'
  const d = Math.max(0, Math.round(Number(detik)))
  const jam = Math.floor(d / 3600)
  const menit = Math.floor((d % 3600) / 60)
  const sisa = d % 60
  if (jam) return `${jam}j ${String(menit).padStart(2, '0')}m`
  return `${String(menit).padStart(2, '0')}m ${String(sisa).padStart(2, '0')}s`
}

export function jamWibDetik(iso) {
  if (!iso) return '–'
  const w = new Date(iso)
  if (Number.isNaN(w.getTime())) return '–'
  return `${w.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour12: false })} WIB`
}

export function tanggalPendek(iso) {
  return String(iso || '').slice(0, 10)
}

// Kepatuhan target layanan loket: pasien Selesai dengan durasi layanan ≤ target (NEXT_PUBLIC_TARGET_PELAYANAN_MENIT).
export function kepatuhanTarget(rows, target = targetPelayananDetik()) {
  const selesai = rows.filter((r) => r.status_pendaftaran === 'done' && r.durasi_pelayanan_detik !== null && r.durasi_pelayanan_detik !== undefined)
  if (!selesai.length) return { persen: null, memenuhi: 0, jumlah: 0, target }
  const memenuhi = selesai.filter((r) => Number(r.durasi_pelayanan_detik) <= target).length
  return { persen: Math.round((memenuhi / selesai.length) * 1000) / 10, memenuhi, jumlah: selesai.length, target }
}

export function tulisanStatus(row) {
  const label = LABEL_STATUS[row.status_pendaftaran] || row.status_pendaftaran
  const lewati = Number(row.jumlah_lewati) || 0
  if (!lewati) return label
  return row.status_pendaftaran === 'skipped' ? `${label} (${lewati}×)` : `${label} · dilewati ${lewati}×`
}

export function tulisanPetugas(row) {
  const loket = formatLoket(row.loket)
  if (!loket && !row.nama_petugas) return '–'
  return [loket, row.nama_petugas].filter(Boolean).join(' – ')
}

export function cariRekap(rows, kata = '') {
  const k = kata.trim().toLowerCase()
  if (!k) return rows
  const nomor = k.replace(/[\s-]/g, '')
  return rows.filter(
    (r) =>
      String(r.tiketreg).toLowerCase().replace(/-/g, '').includes(nomor) ||
      String(r.norm || '').includes(k) ||
      String(r.nama_pasien || '').toLowerCase().includes(k)
  )
}

// Periode ditulis dengan nama bulan agar mudah dibaca di layar dan kertas: "2 Desember 2026 s.d. 5 Desember 2026".
export function periodeTeks(filters) {
  if (!filters) return ''
  const mulai = formatTanggalIndonesia(filters.tanggal_mulai)
  return filters.tanggal_mulai === filters.tanggal_selesai ? mulai : `${mulai} s.d. ${formatTanggalIndonesia(filters.tanggal_selesai)}`
}

export const KOLOM_EKSPOR_REKAP = [
  { judul: 'Tanggal', ambil: (r) => tanggalPendek(r.tanggalberobat), lebar: 11 },
  { judul: 'No Antrian', ambil: (r) => r.tiketreg },
  { judul: 'Poliklinik', ambil: (r) => r.nama_poli || r.poli, lebar: 20 },
  { judul: 'Penjamin', ambil: (r) => (String(r.jenisantrian).toUpperCase() === 'BPJS' ? 'BPJS' : 'Umum') },
  { judul: 'No RM', ambil: (r) => r.norm || '' },
  { judul: 'Nama Pasien', ambil: (r) => r.nama_pasien || '', lebar: 22 },
  { judul: 'Dokter', ambil: (r) => r.nama_dokter || (r.norm ? 'Dokter jaga poliklinik' : ''), lebar: 22 },
  { judul: 'Status Akhir', ambil: tulisanStatus, lebar: 18 },
  { judul: 'Cetak Tiket', ambil: (r) => jamWibDetik(r.task1).replace(' WIB', '') },
  { judul: 'Panggil Loket', ambil: (r) => jamWibDetik(r.task2 || r.waktu_dipanggil).replace(' WIB', '') },
  { judul: 'Selesai Loket', ambil: (r) => jamWibDetik(r.task3).replace(' WIB', '') },
  { judul: 'Waktu Tunggu (detik)', ambil: (r) => (r.durasi_tunggu_detik ?? '') },
  { judul: 'Durasi Layanan (detik)', ambil: (r) => (r.status_pendaftaran === 'done' ? (r.durasi_pelayanan_detik ?? '') : '') },
  { judul: 'Jumlah Dilewati', ambil: (r) => Number(r.jumlah_lewati) || 0 },
  { judul: 'Petugas Loket', ambil: tulisanPetugas, lebar: 22 },
]

// Target waktu tunggu sampai dipanggil ke loket (menit), bisa diatur RS: NEXT_PUBLIC_TARGET_TUNGGU_MENIT (bawaan 15).
export function targetTungguDetik(nilai = process.env.NEXT_PUBLIC_TARGET_TUNGGU_MENIT) {
  const menit = Number(nilai)
  return Number.isFinite(menit) && menit > 0 ? Math.round(menit * 60) : 15 * 60
}
