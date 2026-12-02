// Aturan halaman Jadwal Dokter (Chat 9, Keputusan 7, 10, 26): jadwal, jam praktik, dan kuota dari database
// (hanya-baca untuk Petugas Loket); petugas hanya menandai hadir/tidak hadir untuk dokter aktif yang praktik
// hari ini, dan tanda itu berlaku untuk hari ini saja. Dipakai juga halaman Admin (Chat 10).

// Hari mengikuti database: 1 = Senin … 7 = Minggu.
export const NAMA_HARI = ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']
export const SEMUA_HARI = 'Semua Hari'

export function nomorHari(nama) {
  const indeks = NAMA_HARI.indexOf(nama)
  return indeks > 0 ? indeks : null
}

// Sesi praktik dokter pada satu hari (bisa dua sesi), urut jam mulai.
export function sesiHari(dokter, hari) {
  return (dokter?.jadwal || [])
    .filter((j) => j.hari === hari)
    .sort((a, b) => String(a.jam_mulai).localeCompare(String(b.jam_mulai)))
}

export function tulisanJam(sesi) {
  if (!sesi?.length) return 'Tidak praktik'
  return `${sesi.map((s) => `${s.jam_mulai} – ${s.jam_selesai}`).join(', ')} WIB`
}

// "Senin – Sabtu" bila berurutan, selain itu "Senin, Rabu, Kamis".
export function tulisanHariPraktik(dokter) {
  const hari = [...new Set((dokter?.jadwal || []).map((j) => j.hari))].sort((a, b) => a - b)
  if (!hari.length) return 'Belum ada jadwal'
  const berurutan = hari.length >= 3 && hari.every((h, i) => i === 0 || h === hari[i - 1] + 1)
  if (berurutan) return `${NAMA_HARI[hari[0]]} – ${NAMA_HARI[hari[hari.length - 1]]}`
  return hari.map((h) => NAMA_HARI[h]).join(', ')
}

// Kuota jadwal pada satu hari: jumlah kuota sesi; kosong = tanpa batas.
export function kuotaHari(dokter, hari) {
  const sesi = sesiHari(dokter, hari)
  if (!sesi.length) return null
  if (sesi.some((s) => s.kuota === null || s.kuota === undefined)) return null
  return sesi.reduce((n, s) => n + Number(s.kuota || 0), 0)
}

// hadir | tidak_hadir (hari ini) | tidak_praktik (hari ini) | nonaktif (diatur Admin)
export function statusKehadiran(dokter) {
  if (!dokter?.aktif) return 'nonaktif'
  if (!dokter.praktik_hari_ini) return 'tidak_praktik'
  return dokter.hadir ? 'hadir' : 'tidak_hadir'
}

// Sakelar hanya untuk dokter aktif yang praktik hari ini (Keputusan 26 Usulan 3).
export function bisaUbahKehadiran(dokter) {
  return statusKehadiran(dokter) === 'hadir' || statusKehadiran(dokter) === 'tidak_hadir'
}

export const TULISAN_STATUS = {
  hadir: 'Hadir',
  tidak_hadir: 'Tidak Hadir',
  tidak_praktik: 'Tidak praktik hari ini',
  nonaktif: 'Nonaktif – diatur Admin',
}

export function saringDokter(daftar, { hari = SEMUA_HARI, poli = 'all', status = 'all', cari = '' } = {}) {
  const nomor = nomorHari(hari)
  const kata = String(cari).trim().toLowerCase()
  return daftar
    .filter((d) => {
      if (nomor && !sesiHari(d, nomor).length) return false
      if (poli !== 'all' && d.kode_poli !== poli) return false
      if (status !== 'all' && statusKehadiran(d) !== status) return false
      if (kata) {
        const teks = `${d.namadokter} ${d.spesialisasi || ''} ${d.kodedokter} ${d.poli || ''}`.toLowerCase()
        if (!teks.includes(kata)) return false
      }
      return true
    })
    .sort((a, b) => {
      // Dokter yang praktik hari ini di atas, lalu urut poli dan nama.
      const urut = (d) => (d.aktif ? (d.praktik_hari_ini ? 0 : 1) : 2)
      return (
        urut(a) - urut(b) ||
        String(a.poli || '').localeCompare(String(b.poli || '')) ||
        String(a.namadokter).localeCompare(String(b.namadokter))
      )
    })
}

export function ringkasanKehadiran(daftar) {
  const praktik = daftar.filter((d) => bisaUbahKehadiran(d))
  return {
    praktikHariIni: praktik.length,
    hadir: praktik.filter((d) => d.hadir).length,
    tidakHadir: praktik.filter((d) => !d.hadir).length,
  }
}

export function pesanKehadiran(dokter) {
  if (dokter.hadir) {
    return {
      judul: 'Dokter ditandai hadir',
      detail: `${dokter.namadokter} bisa dipilih lagi di Pendaftaran dan dihitung di kuota Kiosk.`,
    }
  }
  return {
    judul: 'Dokter ditandai tidak hadir',
    detail: `${dokter.namadokter} tidak bisa dipilih di Pendaftaran hari ini. Besok otomatis hadir kembali.`,
  }
}

// Kuota dan tiket poli hari ini (sama dengan perhitungan Kiosk), dari daftar `poli` jawaban GET /api/dokter.
export function kuotaPoliHariIni(daftarPoli, kodePoli) {
  const poli = (daftarPoli || []).find((p) => p.kode_poli === kodePoli)
  if (!poli) return null
  return {
    tiket: Number(poli.jumlah_tiket) || 0,
    kuota: poli.kuota_hari_ini ?? null,
    sisa: poli.sisa_kuota ?? null,
    buka: Boolean(poli.buka),
  }
}
