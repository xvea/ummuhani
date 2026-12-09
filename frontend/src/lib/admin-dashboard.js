// Dashboard Admin (Chat 10, FR-06, Figma "Dashboard Analitik & Monitoring Antrian"): ringkasan antrian hari ini,
// volume per poli, status poli (nomor yang sedang dilayani + loket), dan tiket terbaru. Semua dari data nyata;
// angka yang belum ada datanya ditulis "–", bukan angka contoh.

// Rata-rata selisih dua waktu task (milidetik → detik, dibulatkan sekali). `null` bila belum ada data.
export function rataSelisih(rows, dari, ke) {
  const durasi = rows
    .map((r) => {
      const a = r.task?.[dari]
      const b = r.task?.[ke]
      if (!a || !b) return null
      const ms = new Date(b).getTime() - new Date(a).getTime()
      return Number.isFinite(ms) && ms >= 0 ? ms : null
    })
    .filter((ms) => ms !== null)
  if (!durasi.length) return null
  return Math.round(durasi.reduce((n, ms) => n + ms, 0) / durasi.length / 1000)
}

export function formatDurasi(detik) {
  if (detik === null || detik === undefined) return '–'
  if (detik < 60) return `${detik} detik`
  const menit = Math.round(detik / 60)
  if (menit < 60) return `${menit} menit`
  const jam = Math.floor(menit / 60)
  return `${jam} jam ${menit % 60} menit`
}

const persen = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0)

export function ringkasanHariIni(rows) {
  const jumlah = (...status) => rows.filter((r) => status.includes(r.status_pendaftaran)).length
  const total = rows.length
  const selesai = jumlah('done')
  const dilewati = jumlah('skipped')
  const batal = jumlah('cancelled')
  return {
    total,
    selesai,
    menunggu: jumlah('waiting'),
    dilayani: jumlah('called'),
    dilewati,
    batal,
    persenSelesai: persen(selesai, total),
    persenDilewatiBatal: persen(dilewati + batal, total),
    // Waktu tunggu: tiket diambil (task1) → dipanggil ke loket (task2); layanan loket: task2 → task3 (Keputusan 5).
    rataTunggu: rataSelisih(rows, 'task1', 'task2'),
    rataLayanan: rataSelisih(rows.filter((r) => r.status_pendaftaran === 'done'), 'task2', 'task3'),
  }
}

// Per poli: jumlah tiket per status dan rata-rata tunggu. Poli yang buka atau punya tiket hari ini ikut tampil.
export function volumePerPoli(rows, polies = []) {
  const kode = new Set([...polies.filter((p) => p.aktifonline === 1).map((p) => p.kode_poli), ...rows.map((r) => r.poli)])
  return [...kode]
    .map((k) => {
      const milik = rows.filter((r) => r.poli === k)
      const poli = polies.find((p) => p.kode_poli === k)
      const ringkas = ringkasanHariIni(milik)
      return {
        kode_poli: k,
        nama: poli?.poli || milik[0]?.poliRef?.poli || k,
        ikon: poli?.ikon || null,
        kuota: poli?.kuota ?? null,
        total: ringkas.total,
        selesai: ringkas.selesai,
        menunggu: ringkas.menunggu,
        dilayani: ringkas.dilayani,
        dilewatiBatal: ringkas.dilewati + ringkas.batal,
        rataTunggu: ringkas.rataTunggu,
      }
    })
    .sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama))
}

// Status operasional poli: nomor yang terakhir dipanggil dan masih dilayani, loketnya, sisa menunggu,
// dan dokter yang hadir hari ini (dari GET /api/dokter).
export function statusPoli(rows, polies = [], dokter = []) {
  return polies
    .filter((p) => p.aktifonline === 1)
    .map((p) => {
      const milik = rows.filter((r) => r.poli === p.kode_poli)
      const dilayani = milik
        .filter((r) => r.status_pendaftaran === 'called')
        .sort((a, b) => new Date(b.waktu_dipanggil || 0) - new Date(a.waktu_dipanggil || 0))[0]
      const hadir = dokter.filter((d) => d.kode_poli === p.kode_poli && d.praktik_hari_ini && d.hadir && d.aktif)
      return {
        kode_poli: p.kode_poli,
        nama: p.poli,
        nomor: dilayani?.tiketreg || null,
        loket: dilayani?.loket || null,
        menunggu: milik.filter((r) => r.status_pendaftaran === 'waiting').length,
        dokter: hadir.map((d) => d.namadokter),
      }
    })
}

// Tiket terbaru (paling akhir diambil di Kiosk) di atas.
export function tiketTerbaru(rows) {
  return [...rows].sort((a, b) => Number(b.noindex || 0) - Number(a.noindex || 0))
}

// Kolom file "Ekspor Ringkasan" (per poli).
export const KOLOM_RINGKASAN = [
  { judul: 'Poliklinik', ambil: (v) => v.nama, lebar: 22 },
  { judul: 'Total Tiket', ambil: (v) => v.total },
  { judul: 'Selesai di Loket', ambil: (v) => v.selesai },
  { judul: 'Sedang Dilayani', ambil: (v) => v.dilayani },
  { judul: 'Menunggu', ambil: (v) => v.menunggu },
  { judul: 'Dilewati / Batal', ambil: (v) => v.dilewatiBatal },
  { judul: 'Rata-rata Tunggu', ambil: (v) => formatDurasi(v.rataTunggu) },
]
