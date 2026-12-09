import api from '@/lib/api'

const NATURAL_FEMALE_KEYWORDS = ['microsoft gadis', 'gadis online', 'google bahasa indonesia']
const FEMALE_ID_KEYWORDS = ['gadis', 'female', 'perempuan', 'wanita', 'google bahasa indonesia', 'damayanti']

const DIGIT_ID = {
  0: 'kosong',
  1: 'satu',
  2: 'dua',
  3: 'tiga',
  4: 'empat',
  5: 'lima',
  6: 'enam',
  7: 'tujuh',
  8: 'delapan',
  9: 'sembilan',
}

const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan']

// Angka 1–99 dalam kata Bahasa Indonesia, untuk nomor loket ("Loket 01" dibaca "Loket satu").
export function angkaKeKata(angka) {
  const n = Number(angka)
  if (!Number.isInteger(n) || n < 1 || n > 99) return String(angka)
  if (n < 10) return SATUAN[n]
  if (n === 10) return 'sepuluh'
  if (n === 11) return 'sebelas'
  if (n < 20) return `${SATUAN[n - 10]} belas`
  const puluhan = Math.floor(n / 10)
  const sisa = n % 10
  return `${SATUAN[puluhan]} puluh${sisa ? ` ${SATUAN[sisa]}` : ''}`
}

export function normalizeIndonesianTtsText(text) {
  if (!text) return ''
  // Ubah format kode tiket seperti "A-033" menjadi "A, kosong, tiga, tiga" agar jelas dibaca dalam Bahasa Indonesia.
  return String(text)
    .replace(/\b([A-Z]{1,3})-(\d{1,4})\b/gi, (_, prefix, digits) => {
      const spokenDigits = digits
        .split('')
        .map((d) => DIGIT_ID[d] ?? d)
        .join(', ')
      return `${prefix.toUpperCase()}, ${spokenDigits}`
    })
    .replace(/\bloket (\d{1,2})\b/gi, (_, nomor) => `Loket ${angkaKeKata(nomor)}`)
}

// Suara bawaan komputer (localService) didahulukan karena jaringan RS tidak punya internet publik;
// suara online (contoh "Google Bahasa Indonesia") gagal diputar tanpa internet.
// `hindari` berisi nama suara yang sudah terbukti gagal di perangkat ini.
export function selectBestIndonesianVoice(voices = [], { hindari = [] } = {}) {
  if (!Array.isArray(voices) || voices.length === 0) return null

  const idVoices = voices.filter(
    (v) => String(v.lang || '').toLowerCase().startsWith('id') && !hindari.includes(v.name)
  )
  if (idVoices.length === 0) return null

  const lokal = idVoices.filter((v) => v.localService !== false)
  const kandidat = lokal.length > 0 ? lokal : idVoices

  // Prioritas 1: suara perempuan Bahasa Indonesia yang natural
  const priority1 = kandidat.find((v) => {
    const name = String(v.name || '').toLowerCase()
    return NATURAL_FEMALE_KEYWORDS.some((kw) => name.includes(kw))
  })
  if (priority1) return priority1

  // Prioritas 2: suara Bahasa Indonesia dengan kata kunci suara perempuan
  const priority2 = kandidat.find((v) => {
    const name = String(v.name || '').toLowerCase()
    return FEMALE_ID_KEYWORDS.some((kw) => name.includes(kw))
  })
  if (priority2) return priority2

  // Prioritas 3: suara id-ID mana pun yang tersedia (jangan fallback ke en-US)
  return kandidat[0]
}

// Jenis error yang berarti suara terpilih tidak bisa dipakai (umumnya suara online tanpa internet).
const ERROR_SUARA_TIDAK_TERSEDIA = ['network', 'synthesis-failed', 'synthesis-unavailable', 'voice-unavailable']

// Catat error audio ke Backend (POST /api/logs/audio-error) agar petugas IT tahu bila TV tidak bersuara.
export async function logAudioError(message, code = 'AUDIO_TTS_ERROR', extra = {}) {
  try {
    await api.post('/logs/audio-error', {
      message: String(message).slice(0, 500),
      code,
      ...extra,
    })
  } catch {
    // Abaikan jika logging gagal
  }
}

// Batas waktu satu kalimat. Chrome kadang tidak memanggil `onend`; tanpa batas ini antrean suara berhenti.
const BATAS_SATU_KALIMAT_MS = 20000

/**
 * Antrean suara panggilan Display TV (FR-04, AD #4).
 * Setiap panggilan diputar bergiliran sampai selesai, tidak memotong panggilan sebelumnya,
 * sehingga dua loket yang memanggil hampir bersamaan tetap terdengar dua-duanya.
 * Panggil ulang (jumlah panggilan bertambah) diputar lagi; event yang sama persis tidak diputar dua kali.
 *
 * item: { text, tiketreg, poli, jumlah_panggil, onBlocked? }
 */
export function buatAntreanSuara({ onBlocked, page = '/display', batasMs = BATAS_SATU_KALIMAT_MS } = {}) {
  const antrean = []
  const suaraGagal = []
  let diputar = null
  let timer = null

  const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
  const kunci = (item) => `${item.tiketreg ?? item.text}#${item.jumlah_panggil ?? 0}`
  const info = (item) => ({ page, poli: item.poli ?? null, tiketreg: item.tiketreg ?? null })

  const putarBerikutnya = () => {
    if (diputar || antrean.length === 0) return
    const s = synth()
    if (!s || typeof SpeechSynthesisUtterance === 'undefined') {
      const item = antrean.shift()
      ;(item.onBlocked ?? onBlocked)?.()
      logAudioError('Browser tidak mendukung Web Speech API (speechSynthesis)', 'TTS_UNSUPPORTED', info(item))
      return
    }

    const item = antrean.shift()
    diputar = item
    let beres = false
    const akhiri = (lanjut = true) => {
      if (beres) return
      beres = true
      clearTimeout(timer)
      diputar = null
      if (lanjut) putarBerikutnya()
    }

    try {
      const utterance = new SpeechSynthesisUtterance(normalizeIndonesianTtsText(item.text))
      utterance.lang = 'id-ID'
      utterance.rate = 0.9
      utterance.pitch = 1.05
      const voice = selectBestIndonesianVoice(s.getVoices?.() ?? [], { hindari: suaraGagal })
      if (voice) utterance.voice = voice

      utterance.onend = () => akhiri()
      utterance.onerror = (event) => {
        const jenis = event?.error || 'unknown'
        if (jenis === 'not-allowed') {
          // Browser memblokir suara sebelum layar disentuh: simpan panggilan, putar lagi setelah audio diaktifkan.
          antrean.unshift(item)
          akhiri(false)
          ;(item.onBlocked ?? onBlocked)?.()
          logAudioError('Suara diblokir browser sebelum audio diaktifkan', 'TTS_BLOCKED', info(item))
          return
        }
        // Suara terpilih tidak tersedia (contoh: suara online tanpa internet): jangan dipakai lagi di perangkat ini,
        // lalu ulangi panggilan yang sama sekali dengan suara lain agar pasien tetap mendengar panggilannya.
        if (ERROR_SUARA_TIDAK_TERSEDIA.includes(jenis) && utterance.voice && !item.diulang) {
          if (!suaraGagal.includes(utterance.voice.name)) suaraGagal.push(utterance.voice.name)
          logAudioError(`Suara ${utterance.voice.name} gagal (${jenis}), diulang dengan suara lain`, 'TTS_VOICE_FALLBACK', info(item))
          antrean.unshift({ ...item, diulang: true })
          akhiri()
          return
        }
        // "interrupted"/"canceled" terjadi saat antrean sengaja dihentikan (halaman ditutup), bukan kerusakan.
        if (jenis !== 'interrupted' && jenis !== 'canceled') {
          logAudioError(`SpeechSynthesis error: ${jenis}`, 'TTS_PLAYBACK_ERROR', info(item))
        }
        akhiri()
      }

      timer = setTimeout(() => {
        logAudioError('Suara panggilan tidak selesai dalam batas waktu', 'TTS_TIMEOUT', info(item))
        akhiri()
      }, batasMs)
      s.speak(utterance)
    } catch (err) {
      ;(item.onBlocked ?? onBlocked)?.()
      logAudioError(err?.message || 'Gagal memutar suara TTS', 'TTS_EXCEPTION', info(item))
      akhiri()
    }
  }

  return {
    tambah(item) {
      if (!item?.text) return
      const k = kunci(item)
      if ((diputar && kunci(diputar) === k) || antrean.some((x) => kunci(x) === k)) return
      antrean.push(item)
      putarBerikutnya()
    },
    // Dipanggil setelah petugas menekan "Aktifkan Audio" (sentuhan pengguna membuka izin suara browser).
    lanjutkan() {
      synth()?.resume?.()
      putarBerikutnya()
    },
    hentikan() {
      antrean.length = 0
      clearTimeout(timer)
      diputar = null
      synth()?.cancel?.()
    },
    get jumlah() {
      return antrean.length + (diputar ? 1 : 0)
    },
  }
}

// Ucapkan satu kalimat lewat antrean bersama (dipakai tombol "Uji Coba Suara" di Manajemen Antrian).
// Tidak memotong suara yang sedang diputar.
// Display TV memakai antrean ini: panggilan diputar bergiliran sampai selesai, tidak saling memotong.
// `jumlah_panggil` membuat siaran yang sama tidak diputar dua kali, sedangkan Panggil Ulang tetap diputar lagi.
let antreanBersama = null
export function speakIndonesianTts(text, options = {}) {
  const { page = '/display', poli, tiketreg, jumlah_panggil, onBlocked } = options
  antreanBersama ??= buatAntreanSuara({ page })
  antreanBersama.tambah({ text, poli, tiketreg, jumlah_panggil: jumlah_panggil ?? Date.now(), onBlocked })
}

// Dipanggil setelah tombol "Aktifkan Audio" disentuh: panggilan yang tertahan karena diblokir browser diputar lagi.
export function lanjutkanSuara() {
  antreanBersama?.lanjutkan()
}
