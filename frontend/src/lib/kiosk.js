// Logika kecil layar Kiosk yang tidak bergantung pada tampilan (mudah dites).
// Data poli berasal dari GET /api/kiosk: { aktifonline, penuh, sisa_kuota, dokter: [{ namadokter, hadir, jam_mulai, jam_selesai }] }.

// Kunci permintaan dibuat sekali untuk setiap pasien agar sentuhan ganda tidak membuat dua tiket.
// crypto.randomUUID hanya tersedia di HTTPS/localhost, sedangkan Kiosk di LAN bisa memakai http://<ip-server>.
export function buatKunciKiosk() {
  const acak = new Uint8Array(8)
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(acak)
  else for (let i = 0; i < acak.length; i += 1) acak[i] = Math.floor(Math.random() * 256)
  const hex = Array.from(acak, (b) => b.toString(16).padStart(2, '0')).join('')
  return `kiosk-${Date.now().toString(36)}-${hex}`
}

export function poliBuka(poli) {
  return poli?.aktifonline === 1 || poli?.aktifonline === true
}

// 'buka' | 'tutup' | 'penuh'
export function statusPoli(poli) {
  if (!poliBuka(poli)) return 'tutup'
  return poli?.penuh ? 'penuh' : 'buka'
}

export function jamWib(date = new Date()) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date)
}

// Jadwal yang paling relevan ditampilkan: dokter hadir yang sedang/akan praktik, lalu dokter hadir lain, lalu yang tidak hadir.
export function jadwalUtama(poli, jam = jamWib()) {
  const dokter = Array.isArray(poli?.dokter) ? poli.dokter : []
  const hadir = dokter.filter((d) => d.hadir)
  return (
    hadir.find((d) => d.jam_selesai > jam) || hadir[0] || dokter[0] || null
  )
}

// Alasan poli tidak bisa dipilih, untuk kartu (singkat) dan jendela peringatan (lengkap).
export function alasanTidakTersedia(poli, jam = jamWib()) {
  if (statusPoli(poli) === 'penuh') {
    return { kode: 'penuh', singkat: 'Kuota hari ini penuh', lengkap: 'kuota antrian hari ini sudah penuh.' }
  }
  const dokter = Array.isArray(poli?.dokter) ? poli.dokter : []
  const hadir = dokter.filter((d) => d.hadir)
  if (dokter.length === 0) {
    return { kode: 'tanpa-jadwal', singkat: 'Tidak ada jadwal praktek hari ini', lengkap: 'tidak ada jadwal praktek dokter hari ini.' }
  }
  if (hadir.length === 0) {
    return { kode: 'dokter-berhalangan', singkat: 'Dokter berhalangan hadir', lengkap: 'dokter berhalangan hadir hari ini.' }
  }
  const berikutnya = hadir.find((d) => d.jam_mulai > jam)
  if (berikutnya) {
    return {
      kode: 'belum-mulai',
      singkat: `Praktek buka pukul ${berikutnya.jam_mulai} WIB`,
      lengkap: 'jam praktek dokter belum dimulai.',
    }
  }
  if (hadir.every((d) => d.jam_selesai <= jam)) {
    return { kode: 'sudah-selesai', singkat: 'Praktek hari ini sudah selesai', lengkap: 'jam praktek dokter hari ini sudah selesai.' }
  }
  return { kode: 'tutup', singkat: 'Pendaftaran sedang ditutup', lengkap: 'pendaftaran sedang ditutup sementara.' }
}

// Teks dokter di kartu poli yang buka, contoh "dr. Rahmat · 08:00–12:00" atau "dr. Rahmat +1 dokter".
export function teksDokterKartu(poli, jam = jamWib()) {
  const utama = jadwalUtama(poli, jam)
  if (!utama || !utama.hadir) return null
  const lain = (poli.dokter || []).filter((d) => d.hadir && d !== utama).length
  const nama = lain > 0 ? `${utama.namadokter} +${lain} dokter` : utama.namadokter
  return { nama, jam: `${utama.jam_mulai}–${utama.jam_selesai}` }
}

// Jenis ikon kartu poli di Kiosk, ditentukan dari nama poli yang dibuat Admin. Setiap poli punya ikon sendiri agar
// pasien (termasuk lansia) mudah mengenali tujuannya; poli yang tidak dikenali memakai ikon cadangan.
// Urutan pengecekan penting: "Bedah Umum" harus terbaca bedah, bukan umum; "Penyakit Dalam" bukan "umum".
const POLA_IKON_POLI = [
  ['anak', /anak|pediatri/],
  ['kandungan', /kandungan|obgyn|obsgyn|kebidanan|\bkia\b/],
  ['gigi', /gigi|mulut|dental/],
  ['mata', /mata|optalmo|oftalmo/],
  ['tht', /\btht\b|telinga|hidung|tenggorok/],
  ['jantung', /jantung|kardio/],
  ['paru', /paru|pulmo|respira/],
  ['saraf', /saraf|syaraf|neuro/],
  ['kulit', /kulit|kelamin|dermato/],
  ['tulang', /orto|tulang/],
  ['bedah', /bedah|operasi/],
  ['jiwa', /jiwa|psikiatri|psikolog/],
  ['urologi', /urolog|ginjal|hemodialisa/],
  ['rehab', /rehab|fisio/],
  ['gizi', /gizi/],
  ['dalam', /penyakit dalam|interna/],
  ['umum', /umum/],
]

// Pilihan ikon poli untuk Admin (sama dengan daftar IKON_POLI di Backend).
export const PILIHAN_IKON_POLI = [
  ['umum', 'Umum (stetoskop)'],
  ['dalam', 'Penyakit Dalam'],
  ['anak', 'Anak'],
  ['kandungan', 'Kandungan / Kebidanan'],
  ['gigi', 'Gigi & Mulut'],
  ['mata', 'Mata'],
  ['tht', 'THT'],
  ['jantung', 'Jantung'],
  ['paru', 'Paru'],
  ['saraf', 'Saraf'],
  ['kulit', 'Kulit & Kelamin'],
  ['tulang', 'Tulang / Ortopedi'],
  ['bedah', 'Bedah'],
  ['jiwa', 'Jiwa / Psikologi'],
  ['urologi', 'Urologi / Ginjal'],
  ['rehab', 'Rehabilitasi Medik'],
  ['gizi', 'Gizi'],
  ['lainnya', 'Lainnya (umum)'],
]

export function jenisIkonPoli(namaPoli = '') {
  const nama = String(namaPoli).toLowerCase()
  const cocok = POLA_IKON_POLI.find(([, pola]) => pola.test(nama))
  return cocok ? cocok[0] : 'lainnya'
}

// Tiket terakhir disimpan untuk halaman tiket (Kiosk 3), beserta waktu simpan agar tiket lama tidak tampil lagi.
export const KUNCI_TIKET_KIOSK = 'kiosk_last_ticket'

export function simpanTiketKiosk(tiket) {
  try {
    window.sessionStorage.setItem(KUNCI_TIKET_KIOSK, JSON.stringify({ ...tiket, disimpan_pada: Date.now() }))
  } catch {
    // Abaikan bila sessionStorage tidak tersedia; halaman tiket akan kembali ke layar awal.
  }
}

// Kiosk ID per perangkat (F24). Satu server melayani banyak Kiosk, jadi ID tidak bisa ditulis di build.
// Pintasan Chrome tiap Kiosk membuka /kiosk?kiosk=KSK-UMH-02; ID itu disimpan di perangkat (localStorage)
// sehingga tetap tampil di semua halaman Kiosk walaupun alamat berikutnya tanpa ?kiosk=.
export const KIOSK_ID_BAWAAN = 'KSK-UMH-01'
export const KUNCI_KIOSK_ID = 'kiosk_id'
export const EVENT_KIOSK_ID = 'kiosk-id-berubah'

// Huruf besar, angka, dan tanda minus, maksimal 20 karakter; selain itu diabaikan.
export function normalkanKioskId(nilai) {
  const id = String(nilai ?? '').trim().toUpperCase()
  return /^[A-Z0-9][A-Z0-9-]{0,19}$/.test(id) ? id : null
}

export function bacaKioskId() {
  try {
    return normalkanKioskId(window.localStorage.getItem(KUNCI_KIOSK_ID)) ?? KIOSK_ID_BAWAAN
  } catch {
    return KIOSK_ID_BAWAAN
  }
}

export function simpanKioskIdDariAlamat(search) {
  const id = normalkanKioskId(new URLSearchParams(search ?? '').get('kiosk'))
  if (!id) return null
  try {
    window.localStorage.setItem(KUNCI_KIOSK_ID, id)
    window.dispatchEvent(new Event(EVENT_KIOSK_ID))
  } catch {
    // Penyimpanan tidak tersedia: ID bawaan tetap tampil.
  }
  return id
}

export function langgananKioskId(onUbah) {
  window.addEventListener('storage', onUbah)
  window.addEventListener(EVENT_KIOSK_ID, onUbah)
  return () => {
    window.removeEventListener('storage', onUbah)
    window.removeEventListener(EVENT_KIOSK_ID, onUbah)
  }
}
