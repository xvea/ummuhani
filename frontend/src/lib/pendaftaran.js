// Fungsi bantu halaman Pendaftaran Pasien (Keputusan 20): tiket yang dilayani loket ini, isian dokter,
// dan isi permintaan simpan ke Backend. Tiket tidak pernah dibuat dari halaman ini (F45).
import { milikLoketIni } from '@/lib/antrian-loket'

// Tiket yang sedang dilayani loket ini: nomor berstatus "called" milik loket/petugas ini.
// Satu loket hanya punya satu antrian aktif (Keputusan 24); bila ada lebih dari satu, ambil panggilan terbaru.
export function tiketDilayaniLoket(daftar, user) {
  if (!Array.isArray(daftar) || !user) return null
  const milik = daftar.filter((item) => item?.status_pendaftaran === 'called' && milikLoketIni(item, user))
  if (!milik.length) return null
  return milik.reduce((terbaru, item) =>
    String(item.waktu_dipanggil || '') > String(terbaru.waktu_dipanggil || '') ? item : terbaru
  )
}

// Penanda tiket: tiket berganti (atau selesai) bila penanda ini berubah, sehingga formulir dikosongkan.
export function kunciTiket(tiket) {
  return tiket ? tiket.kodebooking || `${tiket.tiketreg}|${tiket.tanggalberobat || ''}` : null
}

// Penjamin awal mengikuti tiket Kiosk (BPJS/UMUM); petugas boleh menggantinya (Keputusan 20 C).
export function penjaminDariTiket(tiket) {
  return String(tiket?.jenisantrian || '').toUpperCase() === 'UMUM' ? 'Umum' : 'BPJS'
}

// Pilihan dokter di formulir: "dr. Rahmat Hidayat — 08:00–14:00", dokter dengan dua jadwal digabung.
export function labelDokter(dokter) {
  if (!dokter) return ''
  const jam = (dokter.jadwal || []).map((j) => `${j.jam_mulai}–${j.jam_selesai}`).join(', ')
  const nama = jam ? `${dokter.namadokter} — ${jam}` : dokter.namadokter
  return dokter.hadir ? nama : `${nama} (tidak hadir)`
}

// Isi permintaan PUT /api/antrian/:tiketreg/pendaftaran dari isian formulir.
export function isianPendaftaran(form, mode) {
  return {
    pasien: {
      mode,
      norm: mode === 'lama' ? form.norm || '' : '',
      nama: form.nama,
      nik: form.nik,
      no_bpjs: form.jenisPenjamin === 'BPJS' ? form.noBpjs : '',
      tgllahir: form.tanggalLahir,
      jenis_kelamin: form.jenisKelamin || '',
      telp: form.telepon,
      alamat: form.alamat,
    },
    jenisantrian: form.jenisPenjamin === 'BPJS' ? 'BPJS' : 'UMUM',
    dokter: form.dokter || '',
    keterangan: form.keterangan || '',
  }
}

// Pesan kesalahan dari Backend: pesan utama + daftar isian lain yang juga salah (details.fields),
// agar petugas bisa memperbaiki semuanya sekaligus.
export function pesanKesalahan(err, cadangan = 'Gagal menyimpan pendaftaran pasien.') {
  if (!err?.response) {
    return { pesan: 'Server tidak dapat dihubungi. Periksa koneksi lalu coba lagi.', rincian: [] }
  }
  const data = err.response.data
  const pesan = typeof data?.message === 'string' && data.message ? data.message : cadangan
  const fields = data?.details?.fields
  const semua = fields && typeof fields === 'object' ? Object.values(fields).filter((v) => typeof v === 'string') : []
  return { pesan, rincian: semua.filter((teks) => teks !== pesan) }
}
