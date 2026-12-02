// Manajemen Poli Admin (Chat 10, FR-06, Keputusan 6, 10, 11, 12): isian formulir poli, dokter, dan jadwal praktik,
// urutan tampil Kiosk, ringkasan per poli, dan pesan galat per isian dari Backend.

import { NAMA_HARI } from '@/lib/jadwal-dokter'

export const POLI_KOSONG = Object.freeze({
  kode_poli: '',
  poli: '',
  deskripsi: '',
  lokasi: '',
  huruf_antrian: '',
  kuota: '',
  ikon: '',
})

export function isianDariPoli(poli) {
  return {
    kode_poli: poli.kode_poli,
    poli: poli.poli || '',
    deskripsi: poli.deskripsi || '',
    lokasi: poli.lokasi || '',
    huruf_antrian: poli.huruf_antrian || '',
    kuota: poli.kuota ? String(poli.kuota) : '',
    ikon: poli.ikon || '',
  }
}

const angkaBulat = (teks) => (/^\d+$/.test(String(teks).trim()) ? Number(String(teks).trim()) : NaN)

// Pemeriksaan di browser (Backend tetap memeriksa ulang). Mengembalikan { field: pesan }.
export function periksaPoli(isian, { baru = true } = {}) {
  const galat = {}
  if (baru) {
    const kode = isian.kode_poli.trim()
    if (!kode) galat.kode_poli = 'Kode poli wajib diisi'
    else if (kode.length > 20) galat.kode_poli = 'Kode poli maksimal 20 karakter'
    else if (!/^[A-Za-z0-9_-]+$/.test(kode)) galat.kode_poli = 'Kode poli hanya huruf, angka, tanda hubung'
  }
  if (!isian.poli.trim()) galat.poli = 'Nama poliklinik wajib diisi'
  else if (isian.poli.trim().length > 100) galat.poli = 'Nama poliklinik maksimal 100 karakter'
  if (isian.deskripsi.length > 150) galat.deskripsi = 'Deskripsi maksimal 150 karakter'
  if (isian.lokasi.length > 100) galat.lokasi = 'Lokasi maksimal 100 karakter'
  if (isian.huruf_antrian.trim() && !/^[A-Za-z][A-Za-z0-9]{0,2}$/.test(isian.huruf_antrian.trim())) {
    galat.huruf_antrian = 'Huruf antrian 1–3 karakter, diawali huruf (contoh A)'
  }
  if (isian.kuota.trim()) {
    const kuota = angkaBulat(isian.kuota)
    if (!(kuota >= 1 && kuota <= 9999)) galat.kuota = 'Kuota harus angka 1–9999, atau kosong (tanpa batas)'
  }
  return galat
}

export function bodyPoli(isian, { baru = true } = {}) {
  const body = {
    poli: isian.poli.trim(),
    deskripsi: isian.deskripsi.trim() || null,
    lokasi: isian.lokasi.trim() || null,
    kuota: isian.kuota.trim() ? angkaBulat(isian.kuota) : null,
    ikon: isian.ikon || null,
  }
  if (baru) {
    body.kode_poli = isian.kode_poli.trim().toUpperCase()
    if (isian.huruf_antrian.trim()) body.huruf_antrian = isian.huruf_antrian.trim().toUpperCase()
  } else if (isian.huruf_antrian.trim()) {
    body.huruf_antrian = isian.huruf_antrian.trim().toUpperCase()
  }
  return body
}

export const DOKTER_KOSONG = Object.freeze({ namadokter: '', spesialisasi: '', kode_poli: '', aktif: true })

export function periksaDokter(isian) {
  const galat = {}
  if (!isian.namadokter.trim()) galat.namadokter = 'Nama dokter wajib diisi'
  else if (isian.namadokter.trim().length > 40) galat.namadokter = 'Nama dokter maksimal 40 karakter'
  if (isian.spesialisasi.trim().length > 30) galat.spesialisasi = 'Spesialisasi maksimal 30 karakter'
  if (!isian.kode_poli) galat.kode_poli = 'Poliklinik wajib dipilih'
  return galat
}

export function bodyDokter(isian) {
  return {
    namadokter: isian.namadokter.trim(),
    spesialisasi: isian.spesialisasi.trim() || null,
    kode_poli: isian.kode_poli,
    aktif: Boolean(isian.aktif),
  }
}

export const JADWAL_KOSONG = Object.freeze({ hari: '1', jam_mulai: '08:00', jam_selesai: '12:00', kuota: '' })

export function periksaJadwal(isian) {
  const galat = {}
  const hari = Number(isian.hari)
  if (!(hari >= 1 && hari <= 7)) galat.hari = 'Hari wajib dipilih'
  const jam = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!jam.test(isian.jam_mulai)) galat.jam_mulai = 'Jam mulai harus JJ:MM'
  if (!jam.test(isian.jam_selesai)) galat.jam_selesai = 'Jam selesai harus JJ:MM'
  else if (!galat.jam_mulai && isian.jam_selesai <= isian.jam_mulai) galat.jam_selesai = 'Jam selesai harus setelah jam mulai'
  if (String(isian.kuota).trim()) {
    const kuota = angkaBulat(isian.kuota)
    if (!(kuota >= 1 && kuota <= 999)) galat.kuota = 'Kuota harus angka 1–999, atau kosong (tanpa batas)'
  }
  return galat
}

export function bodyJadwal(isian) {
  return {
    hari: Number(isian.hari),
    jam_mulai: isian.jam_mulai,
    jam_selesai: isian.jam_selesai,
    kuota: String(isian.kuota).trim() ? angkaBulat(isian.kuota) : null,
  }
}

export function tulisanJadwal(jadwal) {
  return `${NAMA_HARI[jadwal.hari]} ${jadwal.jam_mulai}–${jadwal.jam_selesai}`
}

// Galat Backend → { pesan, isian }. Pesan per isian dari details.fields (poli memakai kata "wajib diisi" dsb.).
export function galatDariBackend(err, label = {}) {
  const data = err?.response?.data
  const fields = data?.details?.fields
  const isian = {}
  if (fields && typeof fields === 'object' && !Array.isArray(fields)) {
    for (const [nama, pesan] of Object.entries(fields)) {
      const teks = String(pesan)
      isian[nama] = /^[a-z]/.test(teks) && label[nama] ? `${label[nama]} ${teks}` : teks
    }
  } else if (data?.details?.field) {
    isian[data.details.field] = data.message
  }
  const pesan =
    data?.message || (err?.response ? 'Server menolak permintaan.' : 'Server tidak dapat dihubungi. Periksa jaringan atau server.')
  return { pesan, isian }
}

// Geser satu poli ke atas (-1) atau ke bawah (+1); mengembalikan daftar kode baru atau null bila tidak bisa.
export function geserUrutan(polies, kode, arah) {
  const daftar = polies.map((p) => p.kode_poli)
  const i = daftar.indexOf(kode)
  const j = i + arah
  if (i < 0 || j < 0 || j >= daftar.length) return null
  ;[daftar[i], daftar[j]] = [daftar[j], daftar[i]]
  return daftar
}

// Jumlah selesai/menunggu per poli dari daftar antrian hari ini.
export function hitungPerPoli(antrian) {
  const peta = {}
  for (const r of antrian) {
    const p = (peta[r.poli] ||= { total: 0, selesai: 0, menunggu: 0 })
    p.total += 1
    if (r.status_pendaftaran === 'done') p.selesai += 1
    if (r.status_pendaftaran === 'waiting') p.menunggu += 1
  }
  return peta
}

export function saringPoli(polies, { cari = '', status = 'all' } = {}) {
  const kata = cari.trim().toLowerCase()
  return polies.filter((p) => {
    if (status === 'buka' && p.aktifonline !== 1) return false
    if (status === 'tutup' && p.aktifonline === 1) return false
    if (kata && !`${p.kode_poli} ${p.poli} ${p.deskripsi || ''}`.toLowerCase().includes(kata)) return false
    return true
  })
}

export const KOLOM_EKSPOR_POLI = [
  { judul: 'Urutan', ambil: (p) => p.urutan },
  { judul: 'Kode', ambil: (p) => p.kode_poli },
  { judul: 'Poliklinik', ambil: (p) => p.poli, lebar: 22 },
  { judul: 'Huruf Antrian', ambil: (p) => p.huruf_antrian },
  { judul: 'Lokasi', ambil: (p) => p.lokasi || '', lebar: 18 },
  { judul: 'Status', ambil: (p) => (p.aktifonline === 1 ? 'Buka' : 'Tutup') },
  { judul: 'Kuota Poli', ambil: (p) => p.kuota ?? 'Tanpa batas' },
  { judul: 'Tiket Hari Ini', ambil: (p) => p.jumlah_antrian_hari_ini ?? 0 },
]
