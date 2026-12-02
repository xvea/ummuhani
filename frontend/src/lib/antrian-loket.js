// Aturan tampilan Panel Loket untuk antrean bersama semua poli (Keputusan 3) dan nomor yang dilewati (Keputusan 21).

// Antrian ini sedang dilayani loket yang login: dipanggil dari nomor loket ini, atau oleh petugas ini
// (bila nomor loketnya baru dipindah Admin). Aturannya sama dengan pemeriksaan di Backend.
export function milikLoketIni(antrian, user) {
  if (!antrian || !user) return false
  if (Number.isInteger(user.loket) && user.loket > 0 && antrian.loket === user.loket) return true
  return Boolean(user.login) && antrian.petugas === user.login
}

// Nomor yang pernah dilewati dan pasiennya bisa dipanggil langsung bila datang ke loket:
// status Dilewati, atau sudah kembali menunggu setelah dilewati. Nomor Batal tidak bisa.
export function bisaDipanggilLangsung(antrian) {
  if (!antrian) return false
  if (antrian.status_pendaftaran === 'skipped') return true
  return antrian.status_pendaftaran === 'waiting' && Number(antrian.jumlah_lewati) > 0
}

// Menggabungkan satu antrian yang berubah (hasil aksi atau siaran Socket.io) ke daftar.
export function gabungAntrian(daftar, antrian) {
  if (!antrian?.tiketreg) return daftar
  const idx = daftar.findIndex((item) => item.tiketreg === antrian.tiketreg)
  if (idx === -1) return [...daftar, antrian]
  const baru = [...daftar]
  baru[idx] = { ...baru[idx], ...antrian }
  return baru
}

// Pesan berhasil setelah aksi di Panel Loket (SRS: "Berhasil dipanggil ulang", "Antrian berhasil dilewati", "Selesai").
// `jenis` = warna kotak pesan: hijau untuk berhasil, kuning untuk nomor yang menjadi Batal.
export function pesanAksi(aksi, antrian, { loket } = {}) {
  const nomor = antrian?.tiketreg ?? ''
  const tujuan = loket || 'loket'
  switch (aksi) {
    case 'call':
      return { judul: 'Berhasil dipanggil', detail: `Nomor ${nomor} dipanggil ke ${tujuan}.`, jenis: 'hijau' }
    case 'langsung':
      return { judul: 'Berhasil dipanggil', detail: `Nomor ${nomor} yang dilewati dipanggil langsung ke ${tujuan}.`, jenis: 'hijau' }
    case 'recall':
      return {
        judul: 'Berhasil dipanggil ulang',
        detail: `Nomor ${nomor} dipanggil lagi (panggilan ke-${antrian?.jumlah_panggil || 2}).`,
        jenis: 'hijau',
      }
    case 'skip': {
      if (antrian?.status_pendaftaran === 'cancelled') {
        return {
          judul: 'Antrian berhasil dilewati',
          detail: `Nomor ${nomor} berstatus Batal karena sudah ${antrian.jumlah_lewati || 2} kali dilewati.`,
          jenis: 'amber',
        }
      }
      const sisa = Number.isInteger(antrian?.kembali_dalam) ? `${antrian.kembali_dalam} pasien lain` : 'beberapa pasien lain'
      return {
        judul: 'Antrian berhasil dilewati',
        detail: `Nomor ${nomor} kembali ke antrean setelah ${sisa} dipanggil, atau panggil langsung bila pasien datang.`,
        jenis: 'hijau',
      }
    }
    case 'done':
      return { judul: 'Selesai', detail: `Pelayanan nomor ${nomor} selesai. Silakan panggil pasien berikutnya.`, jenis: 'hijau' }
    default:
      return null
  }
}

// Keterangan kecil di kartu nomor yang dilewati.
export function keteranganDilewati(antrian) {
  if (antrian.status_pendaftaran === 'cancelled') return `Batal · dilewati ${antrian.jumlah_lewati || 2}×`
  if (antrian.status_pendaftaran === 'waiting') return 'Kembali dari dilewati'
  if (Number.isInteger(antrian.kembali_dalam)) {
    return antrian.kembali_dalam > 0 ? `Kembali setelah ${antrian.kembali_dalam} pasien` : 'Segera kembali ke antrean'
  }
  return 'Bisa dipanggil kembali'
}

// Daftar di Panel Loket hanya menampilkan kartu yang paling perlu tindakan (keputusan pengguna 30 Nov 2026):
// sedang dilayani (loket ini dulu), lalu menunggu sesuai urutan panggil, lalu dilewati; sisa tempat diisi nomor
// yang baru selesai/batal. Daftar lengkap ada di Manajemen Antrian ("Lihat Seluruh N Pasien").
export const BATAS_KARTU_LOKET = 12
const PRIORITAS_STATUS = { called: 0, waiting: 1, skipped: 2, done: 3, cancelled: 4 }

const nomorUrut = (antrian) => (Number.isFinite(Number(antrian.noindex)) ? Number(antrian.noindex) : 0)
const waktuAkhir = (antrian) =>
  new Date(antrian.task?.task3 || antrian.waktu_dilewati || antrian.waktu_dipanggil || 0).getTime() || nomorUrut(antrian)

function bandingkanKartu(a, b, user) {
  const pa = PRIORITAS_STATUS[a.status_pendaftaran] ?? 5
  const pb = PRIORITAS_STATUS[b.status_pendaftaran] ?? 5
  if (pa !== pb) return pa - pb
  if (a.status_pendaftaran === 'called') {
    const milikA = milikLoketIni(a, user) ? 0 : 1
    const milikB = milikLoketIni(b, user) ? 0 : 1
    if (milikA !== milikB) return milikA - milikB
  }
  // Selesai dan Batal: yang terakhir diproses lebih dulu. Lainnya: urutan tiket diambil (= urutan panggil).
  if (pa >= 3) return waktuAkhir(b) - waktuAkhir(a)
  return nomorUrut(a) - nomorUrut(b) || String(a.tiketreg || '').localeCompare(String(b.tiketreg || ''))
}

export function susunDaftarLoket(queues, { user = null, statusFilter = 'all', cari = '', batas = BATAS_KARTU_LOKET } = {}) {
  const teks = cari.trim().toLowerCase()
  const cocok = queues.filter((q) => {
    if (statusFilter !== 'all' && q.status_pendaftaran !== statusFilter) return false
    if (!teks) return true
    return (
      String(q.tiketreg || '').toLowerCase().includes(teks) || String(q.pasien?.nama || '').toLowerCase().includes(teks)
    )
  })
  const urut = [...cocok].sort((a, b) => bandingkanKartu(a, b, user))
  if (urut.length <= batas) return { tampil: urut, jumlahCocok: cocok.length }

  // Nomor yang dilewati selalu mendapat tempat (pasiennya bisa datang kapan saja untuk Panggil Langsung),
  // tetapi paling sedikit 4 kartu tetap untuk pasien menunggu. Urutan tampil tidak berubah.
  const per = (status) => urut.filter((q) => q.status_pendaftaran === status)
  const dilayani = per('called').slice(0, batas)
  const menunggu = per('waiting')
  const dilewati = per('skipped')
  let sisa = batas - dilayani.length
  const jatahDilewati = Math.min(dilewati.length, Math.max(0, sisa - Math.min(menunggu.length, 4)))
  const tampilMenunggu = menunggu.slice(0, sisa - jatahDilewati)
  sisa -= tampilMenunggu.length
  const tampilDilewati = dilewati.slice(0, sisa)
  sisa -= tampilDilewati.length
  const lainnya = urut.filter((q) => !['called', 'waiting', 'skipped'].includes(q.status_pendaftaran)).slice(0, sisa)
  return { tampil: [...dilayani, ...tampilMenunggu, ...tampilDilewati, ...lainnya], jumlahCocok: cocok.length }
}
