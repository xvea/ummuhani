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
