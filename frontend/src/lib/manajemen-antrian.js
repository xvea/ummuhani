// Aturan halaman Manajemen Antrian (Chat 9, Keputusan 26): daftar seluruh antrian per tanggal dari database,
// filter & cari, label status berbahasa Indonesia, dan kolom ekspor Excel/CSV.

import { formatLoket } from '@/components/dashboard/menu'

export const LABEL_STATUS = {
  waiting: 'Menunggu',
  called: 'Sedang Dilayani',
  done: 'Selesai',
  skipped: 'Dilewati',
  cancelled: 'Batal',
}

// Tanggal hari ini di Jakarta, format YYYY-MM-DD (sama dengan isian tanggal dan Backend).
export function tanggalJakarta(waktu = new Date()) {
  return waktu.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
}

// Waktu ISO (UTC dari database) → jam Jakarta HH:MM:SS. Kosong bila belum ada.
export function jamJakarta(iso) {
  if (!iso) return ''
  const waktu = new Date(iso)
  if (Number.isNaN(waktu.getTime())) return ''
  return waktu.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour12: false })
}

// Siaran Socket.io selalu tentang antrian hari ini: hanya diterapkan bila petugas sedang melihat hari ini,
// agar tiket baru tidak masuk ke daftar tanggal lain.
export function siaranBerlaku(tanggalDilihat, hariIni = tanggalJakarta()) {
  return Boolean(tanggalDilihat) && tanggalDilihat === hariIni
}

export function hitungStatus(rows) {
  const jumlah = (...status) => rows.filter((r) => status.includes(r.status_pendaftaran)).length
  return {
    all: rows.length,
    waiting: jumlah('waiting'),
    called: jumlah('called'),
    done: jumlah('done'),
    skipped: jumlah('skipped', 'cancelled'),
  }
}

const tanpaTanda = (teks) => String(teks ?? '').toLowerCase().replace(/[\s-]/g, '')

// `status` 'skipped' = pil "Dilewati / Batal" (keduanya). Cari: No antrian (boleh tanpa tanda hubung), No RM, nama.
export function saringAntrian(rows, { cari = '', poli = 'all', penjamin = 'all', status = 'all', urutan = 'asc' } = {}) {
  const kata = String(cari).trim().toLowerCase()
  const kataNomor = tanpaTanda(kata)
  const hasil = rows.filter((row) => {
    if (poli !== 'all' && row.poli !== poli) return false
    if (penjamin !== 'all' && String(row.jenisantrian || 'UMUM').toUpperCase() !== String(penjamin).toUpperCase()) return false
    if (status === 'skipped') {
      if (!['skipped', 'cancelled'].includes(row.status_pendaftaran)) return false
    } else if (status !== 'all' && row.status_pendaftaran !== status) return false
    if (kata) {
      const cocok =
        (kataNomor && tanpaTanda(row.tiketreg).includes(kataNomor)) ||
        String(row.norm || '').toLowerCase().includes(kata) ||
        String(row.pasien?.nama || '').toLowerCase().includes(kata)
      if (!cocok) return false
    }
    return true
  })
  // Urutan ambil tiket = noindex (berurutan untuk semua poli); jam tiket sebagai cadangan.
  const kunci = (r) => (Number.isFinite(Number(r.noindex)) ? Number(r.noindex) : 0)
  return hasil.sort((a, b) => {
    const beda = kunci(a) - kunci(b) || String(a.jamdatang || '').localeCompare(String(b.jamdatang || ''))
    return urutan === 'desc' ? -beda : beda
  })
}

// Tulisan jujur untuk kolom yang belum terisi: tiket belum didaftarkan di loket tidak punya pasien/dokter.
export function tulisanPasien(row) {
  return row?.pasien?.nama || 'Belum didaftarkan'
}

export function tulisanDokter(row) {
  if (row?.dokterRef?.namadokter) return row.dokterRef.namadokter
  return row?.norm ? 'Dokter jaga poliklinik' : '–'
}

export function tulisanPenjamin(row) {
  return String(row?.jenisantrian || 'UMUM').toUpperCase() === 'BPJS' ? 'BPJS' : 'Umum'
}

// Kolom file ekspor (Excel/CSV). Waktu memakai jam Jakarta.
export const KOLOM_EKSPOR = [
  { judul: 'No Antrian', ambil: (r) => r.tiketreg, lebar: 11 },
  { judul: 'Tanggal', ambil: (r) => String(r.tanggalberobat || '').slice(0, 10), lebar: 11 },
  { judul: 'Poli', ambil: (r) => r.poliRef?.poli || r.poli, lebar: 18 },
  { judul: 'Penjamin', ambil: tulisanPenjamin },
  { judul: 'No RM', ambil: (r) => r.norm || '' },
  { judul: 'Nama Pasien', ambil: (r) => r.pasien?.nama || '', lebar: 24 },
  { judul: 'Dokter', ambil: (r) => (r.norm ? tulisanDokter(r) : ''), lebar: 24 },
  { judul: 'Status', ambil: (r) => LABEL_STATUS[r.status_pendaftaran] || r.status_pendaftaran || '' },
  { judul: 'Loket', ambil: (r) => formatLoket(r.loket) || '' },
  { judul: 'Jam Ambil Tiket', ambil: (r) => jamJakarta(r.task?.task1) || r.jamdatang || '' },
  { judul: 'Jam Dipanggil', ambil: (r) => jamJakarta(r.task?.task2 || r.waktu_dipanggil) },
  { judul: 'Jam Selesai di Loket', ambil: (r) => jamJakarta(r.task?.task3) },
  { judul: 'Jumlah Dilewati', ambil: (r) => Number(r.jumlah_lewati) || 0 },
  { judul: 'Keterangan', ambil: (r) => r.keterangan || '', lebar: 20 },
]

export function namaBerkasEkspor(tanggal) {
  return `antrian-${tanggal || tanggalJakarta()}`
}
