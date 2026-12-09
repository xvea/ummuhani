// Penyusun isi Bukti Pendaftaran Rawat Jalan (struk 80 mm) yang dicetak petugas loket setelah pendaftaran disimpan.

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

// Usia dari tanggal lahir (YYYY-MM-DD) sampai tanggal acuan (YYYY-MM-DD), contoh "21 Tahun 9 Bulan".
export function hitungUsia(tanggalLahir, tanggalAcuan) {
  if (!tanggalLahir || !tanggalAcuan) return '-'
  const lahir = new Date(tanggalLahir)
  const acuan = new Date(tanggalAcuan)
  if (Number.isNaN(lahir.getTime()) || Number.isNaN(acuan.getTime())) return '-'
  let tahun = acuan.getFullYear() - lahir.getFullYear()
  let bulan = acuan.getMonth() - lahir.getMonth()
  if (acuan.getDate() < lahir.getDate()) bulan -= 1
  if (bulan < 0) {
    tahun -= 1
    bulan += 12
  }
  if (tahun < 0) return '-'
  return `${tahun} Tahun ${bulan} Bulan`
}

// "2026-11-29" -> "29 November 2026".
export function formatTanggalIndonesia(iso) {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  if (!cocok) return '-'
  const [, tahun, bulan, hari] = cocok
  const namaBulan = BULAN[Number(bulan) - 1]
  return namaBulan ? `${Number(hari)} ${namaBulan} ${tahun}` : '-'
}

// NIK di kertas disamarkan bagian tengahnya agar aman bila bukti tercecer: 3303011205800001 -> 330301******0001.
export function samarkanNik(nik) {
  const angka = String(nik || '').replace(/\D/g, '')
  if (angka.length < 10) return angka || '-'
  return `${angka.slice(0, 6)}${'*'.repeat(angka.length - 10)}${angka.slice(-4)}`
}

// Waktu cetak dalam WIB, contoh "29 November 2026, 20:21 WIB".
export function waktuCetakWib(tanggal = new Date()) {
  const bagian = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .formatToParts(tanggal)
      .map((p) => [p.type, p.value])
  )
  return `${formatTanggalIndonesia(`${bagian.year}-${bagian.month}-${bagian.day}`)}, ${bagian.hour}:${bagian.minute} WIB`
}

// Menyusun data yang dicetak dari isian formulir pendaftaran.
export function susunBuktiPendaftaran({ form, poli, tiket, loket, petugas, pasienBaru, tanggalHariIni, waktu = new Date() }) {
  const bpjs = form.jenisPenjamin === 'BPJS'
  return {
    nomorAntrian: tiket?.tiketreg || '-',
    kodebooking: tiket?.kodebooking || '',
    norm: form.norm || (pasienBaru ? 'Pasien baru' : '-'),
    nama: form.nama.trim(),
    nik: samarkanNik(form.nik),
    tanggalLahir: formatTanggalIndonesia(form.tanggalLahir),
    usia: hitungUsia(form.tanggalLahir, tanggalHariIni),
    penjamin: bpjs ? 'BPJS Kesehatan' : 'Umum',
    noBpjs: bpjs ? form.noBpjs.trim() : '',
    namaPoli: poli?.poli || form.poli,
    lokasiPoli: poli?.lokasi || '',
    dokter: form.dokter || 'Dokter jaga poliklinik',
    tanggalBerobat: formatTanggalIndonesia(form.tanggalBerobat),
    loket: loket || '-',
    petugas: petugas || '-',
    waktuCetak: waktuCetakWib(waktu),
  }
}
