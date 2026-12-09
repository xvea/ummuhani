// Rata-rata lama pelayanan di loket (Keputusan 5): dari dipanggil ke loket (task2) sampai Selesai di loket (task3).
// Bila task2 belum tercatat, waktu_dipanggil dipakai sebagai cadangan. Hanya antrian yang sudah Selesai yang dihitung.

const MENIT_BAWAAN = 5

// Target lama pelayanan per pasien (menit), bisa diatur per RS lewat .env Frontend: NEXT_PUBLIC_TARGET_PELAYANAN_MENIT.
export function targetPelayananDetik(nilai = process.env.NEXT_PUBLIC_TARGET_PELAYANAN_MENIT) {
  const menit = Number(nilai)
  return Number.isFinite(menit) && menit > 0 ? Math.round(menit * 60) : MENIT_BAWAAN * 60
}

export function formatMenitDetik(detik) {
  const menit = String(Math.floor(detik / 60)).padStart(2, '0')
  const sisa = String(detik % 60).padStart(2, '0')
  return `${menit}:${sisa}`
}

// Mengembalikan { detik, label, jumlah }; detik = null bila belum ada pasien yang selesai dilayani.
export function hitungRataPelayanan(daftarAntrian = []) {
  const durasi = daftarAntrian
    .filter((antrian) => antrian?.status_pendaftaran === 'done')
    .map((antrian) => {
      const mulai = antrian.task?.task2 || antrian.waktu_dipanggil
      const selesai = antrian.task?.task3
      if (!mulai || !selesai) return null
      // Dihitung dalam milidetik; pembulatan ke detik hanya sekali di akhir agar rata-rata tidak bergeser.
      const milidetik = new Date(selesai).getTime() - new Date(mulai).getTime()
      return Number.isFinite(milidetik) && milidetik >= 0 ? milidetik : null
    })
    .filter((milidetik) => milidetik !== null)

  if (durasi.length === 0) return { detik: null, label: '--:--', jumlah: 0 }
  const rata = Math.round(durasi.reduce((total, milidetik) => total + milidetik, 0) / durasi.length / 1000)
  return { detik: rata, label: formatMenitDetik(rata), jumlah: durasi.length }
}
