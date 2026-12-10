// Manajemen Pegawai (Chat 11, FR-07, AD #10): akun Petugas Loket dan Administrator dikelola Admin.
// Administrator tidak punya nomor loket; peran akun dipilih saat dibuat dan tidak bisa diubah.

import { formatLoket } from '@/components/dashboard/menu'

export const AKUN_KOSONG = Object.freeze({ grupuser: 'petugas', login: '', namalengkap: '', nip: '', loket: '', password: '', aktif: true })

export const labelPeran = (grupuser) => (grupuser === 'admin' ? 'Administrator' : 'Petugas Loket')

export function isianDariAkun(akun) {
  return {
    grupuser: akun.grupuser === 'admin' ? 'admin' : 'petugas',
    login: akun.login,
    namalengkap: akun.namalengkap || '',
    nip: akun.nip || '',
    loket: akun.loket ? String(akun.loket) : '',
    password: '',
    aktif: akun.aktif === 1 || akun.aktif === true,
  }
}

// Pemeriksaan di browser (Backend tetap memeriksa ulang). `baru` = tambah akun (username & password wajib).
export function periksaAkun(isian, { baru = true } = {}) {
  const galat = {}
  if (baru) {
    const login = isian.login.trim()
    if (!login) galat.login = 'Username wajib diisi'
    else if (login.length > 50) galat.login = 'Username maksimal 50 karakter'
    else if (!/^[A-Za-z0-9._-]+$/.test(login)) galat.login = 'Username tanpa spasi: huruf, angka, titik, garis bawah, tanda hubung'
  }
  if (!isian.namalengkap.trim()) galat.namalengkap = 'Nama lengkap wajib diisi'
  else if (isian.namalengkap.trim().length > 50) galat.namalengkap = 'Nama lengkap maksimal 50 karakter'
  if (isian.nip.trim().length > 30) galat.nip = 'NIP maksimal 30 karakter'
  if (isian.grupuser !== 'admin' && isian.loket.trim()) {
    const loket = Number(isian.loket)
    if (!(Number.isInteger(loket) && loket >= 1 && loket <= 99)) galat.loket = 'Nomor loket harus angka 1–99'
  }
  if (baru || isian.password) {
    if (isian.password.length < 8) galat.password = baru ? 'Password minimal 8 karakter' : 'Password baru minimal 8 karakter'
    else if (isian.password.length > 72) galat.password = 'Password maksimal 72 karakter'
  }
  return galat
}

export function bodyAkun(isian, { baru = true } = {}) {
  const body = {
    namalengkap: isian.namalengkap.trim(),
    nip: isian.nip.trim() || null,
    loket: isian.grupuser !== 'admin' && isian.loket.trim() ? Number(isian.loket) : null,
    aktif: isian.aktif ? 1 : 0,
  }
  if (baru) {
    body.login = isian.login.trim()
    body.grupuser = isian.grupuser === 'admin' ? 'admin' : 'petugas'
  }
  if (isian.password) body.password = isian.password
  return body
}

export function saringAkun(akun, { cari = '', status = 'all', peran = 'all' } = {}) {
  const kata = cari.trim().toLowerCase()
  return akun.filter((a) => {
    if (status === 'aktif' && a.aktif !== 1) return false
    if (status === 'nonaktif' && a.aktif === 1) return false
    if (peran !== 'all' && a.grupuser !== peran) return false
    if (kata && !`${a.namalengkap} ${a.login} ${a.nip || ''}`.toLowerCase().includes(kata)) return false
    return true
  })
}

export function ringkasanAkun(akun) {
  const petugas = akun.filter((a) => a.grupuser === 'petugas')
  return {
    petugas: petugas.length,
    aktif: petugas.filter((a) => a.aktif === 1).length,
    nonaktif: petugas.filter((a) => a.aktif !== 1).length,
    admin: akun.filter((a) => a.grupuser === 'admin').length,
  }
}

export function inisial(nama = '') {
  const kata = String(nama).replace(/,.*$/, '').trim().split(/\s+/).filter(Boolean)
  return (kata[0]?.[0] || '?').toUpperCase() + (kata[1]?.[0] || '').toUpperCase()
}

const tanggalJkt = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })

// "Hari ini, 07:15 WIB" / "Kemarin, 16:40 WIB" / "21 Okt 2026, 16:40 WIB" / "Belum pernah login".
export function tulisanTerakhirLogin(iso, sekarang = new Date()) {
  if (!iso) return 'Belum pernah login'
  const waktu = new Date(iso)
  if (Number.isNaN(waktu.getTime())) return '–'
  const jam = waktu.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false })
  const hari = tanggalJkt(waktu)
  if (hari === tanggalJkt(sekarang)) return `Hari ini, ${jam} WIB`
  const kemarin = new Date(sekarang.getTime() - 86400000)
  if (hari === tanggalJkt(kemarin)) return `Kemarin, ${jam} WIB`
  const tgl = waktu.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' })
  return `${tgl}, ${jam} WIB`
}

export const KOLOM_EKSPOR_AKUN = [
  { judul: 'Nama Lengkap', ambil: (a) => a.namalengkap, lebar: 26 },
  { judul: 'Username', ambil: (a) => a.login, lebar: 16 },
  { judul: 'NIP', ambil: (a) => a.nip || '', lebar: 20 },
  { judul: 'Peran', ambil: (a) => (a.grupuser === 'admin' ? 'Administrator' : 'Petugas Loket') },
  { judul: 'Loket', ambil: (a) => formatLoket(a.loket) || '' },
  { judul: 'Status', ambil: (a) => (a.aktif === 1 ? 'Aktif' : 'Nonaktif') },
  { judul: 'Antrian Dilayani', ambil: (a) => a.jumlah_layanan ?? 0 },
  { judul: 'Terakhir Login', ambil: (a) => tulisanTerakhirLogin(a.terakhir_login), lebar: 22 },
]
