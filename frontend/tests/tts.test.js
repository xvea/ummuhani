import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import { angkaKeKata, buatAntreanSuara, normalizeIndonesianTtsText } from '@/lib/tts'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

// Web Speech API palsu: ucapan selesai hanya bila tes memanggil `selesaikan()`.
let ucapan
class UtterancePalsu {
  constructor(text) {
    this.text = text
  }
}

beforeEach(() => {
  ucapan = []
  globalThis.SpeechSynthesisUtterance = UtterancePalsu
  window.speechSynthesis = {
    speak: vi.fn((u) => ucapan.push(u)),
    cancel: vi.fn(),
    resume: vi.fn(),
    getVoices: () => [{ name: 'Google US English', lang: 'en-US' }, { name: 'Google Bahasa Indonesia', lang: 'id-ID' }],
  }
  api.post.mockResolvedValue({})
})

afterEach(() => {
  vi.useRealTimers()
  delete window.speechSynthesis
  delete globalThis.SpeechSynthesisUtterance
})

const panggilan = (tiketreg, loket, jumlah_panggil = 1) => ({
  tiketreg,
  poli: 'UMUM',
  jumlah_panggil,
  text: `Nomor antrian ${tiketreg}, silakan menuju Loket ${String(loket).padStart(2, '0')}`,
})

describe('kalimat suara', () => {
  it('nomor tiket dibaca per digit dan nomor loket dibaca sebagai angka', () => {
    expect(normalizeIndonesianTtsText('Nomor antrian A-033, silakan menuju Loket 01')).toBe(
      'Nomor antrian A, kosong, tiga, tiga, silakan menuju Loket satu'
    )
    expect(normalizeIndonesianTtsText('Nomor antrian B-120, silakan menuju Loket 12')).toBe(
      'Nomor antrian B, satu, dua, kosong, silakan menuju Loket dua belas'
    )
  })

  it('angka 1–99 diubah menjadi kata Bahasa Indonesia', () => {
    expect([1, 10, 11, 15, 20, 21, 99].map(angkaKeKata)).toEqual([
      'satu',
      'sepuluh',
      'sebelas',
      'lima belas',
      'dua puluh',
      'dua puluh satu',
      'sembilan puluh sembilan',
    ])
  })
})

describe('antrean suara Display', () => {
  it('memakai suara Bahasa Indonesia dan id-ID', () => {
    buatAntreanSuara().tambah(panggilan('A-001', 1))
    expect(ucapan[0].lang).toBe('id-ID')
    expect(ucapan[0].voice.name).toBe('Google Bahasa Indonesia')
  })

  it('panggilan kedua menunggu panggilan pertama selesai, tanpa memotong', () => {
    const antrean = buatAntreanSuara()
    antrean.tambah(panggilan('A-001', 1))
    antrean.tambah(panggilan('B-001', 2))

    expect(ucapan).toHaveLength(1)
    expect(window.speechSynthesis.cancel).not.toHaveBeenCalled()
    expect(antrean.jumlah).toBe(2)

    ucapan[0].onend()
    expect(ucapan).toHaveLength(2)
    expect(ucapan[1].text).toContain('B, kosong, kosong, satu')

    ucapan[1].onend()
    expect(antrean.jumlah).toBe(0)
  })

  it('event yang sama tidak diputar dua kali, tetapi panggil ulang diputar lagi', () => {
    const antrean = buatAntreanSuara()
    antrean.tambah(panggilan('A-001', 1))
    antrean.tambah(panggilan('A-001', 1))
    antrean.tambah(panggilan('A-001', 1, 2))

    ucapan[0].onend()
    ucapan[1]?.onend()
    expect(ucapan).toHaveLength(2)
  })

  it('error pemutaran dicatat ke Backend dan antrean tetap berlanjut', async () => {
    const antrean = buatAntreanSuara()
    antrean.tambah(panggilan('A-001', 1))
    antrean.tambah(panggilan('B-001', 2))

    ucapan[0].onerror({ error: 'audio-busy' })
    expect(api.post).toHaveBeenCalledWith(
      '/logs/audio-error',
      expect.objectContaining({ code: 'TTS_PLAYBACK_ERROR', tiketreg: 'A-001', page: '/display' })
    )
    expect(ucapan).toHaveLength(2)
  })

  it('suara yang tidak pernah selesai (bug Chrome) dilewati setelah batas waktu dan dicatat', () => {
    vi.useFakeTimers()
    const antrean = buatAntreanSuara({ batasMs: 1000 })
    antrean.tambah(panggilan('A-001', 1))
    antrean.tambah(panggilan('B-001', 2))

    vi.advanceTimersByTime(1000)
    expect(ucapan).toHaveLength(2)
    expect(api.post).toHaveBeenCalledWith('/logs/audio-error', expect.objectContaining({ code: 'TTS_TIMEOUT' }))
  })

  it('diblokir browser: panggilan disimpan dan diputar lagi setelah audio diaktifkan', () => {
    const onBlocked = vi.fn()
    const antrean = buatAntreanSuara({ onBlocked })
    antrean.tambah(panggilan('A-001', 1))

    ucapan[0].onerror({ error: 'not-allowed' })
    expect(onBlocked).toHaveBeenCalled()
    expect(antrean.jumlah).toBe(1)

    antrean.lanjutkan()
    expect(window.speechSynthesis.resume).toHaveBeenCalled()
    expect(ucapan).toHaveLength(2)
    expect(ucapan[1].text).toBe(ucapan[0].text)
  })

  it('dihentikan saat halaman ditutup tanpa mencatat error palsu', () => {
    const antrean = buatAntreanSuara()
    antrean.tambah(panggilan('A-001', 1))
    antrean.tambah(panggilan('B-001', 2))

    antrean.hentikan()
    ucapan[0].onerror({ error: 'interrupted' })

    expect(window.speechSynthesis.cancel).toHaveBeenCalled()
    expect(antrean.jumlah).toBe(0)
    expect(ucapan).toHaveLength(1)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('browser tanpa Web Speech API: Display diberi tahu dan error dicatat', () => {
    delete window.speechSynthesis
    const onBlocked = vi.fn()
    buatAntreanSuara({ onBlocked }).tambah(panggilan('A-001', 1))

    expect(onBlocked).toHaveBeenCalled()
    expect(api.post).toHaveBeenCalledWith('/logs/audio-error', expect.objectContaining({ code: 'TTS_UNSUPPORTED' }))
  })
})

describe('suara di jaringan RS tanpa internet', () => {
  const suaraOnline = { name: 'Google Bahasa Indonesia', lang: 'id-ID', localService: false }
  const suaraLokal = { name: 'Microsoft Andika - Indonesian (Indonesia)', lang: 'id-ID', localService: true }

  it('suara bawaan komputer didahulukan daripada suara online', () => {
    window.speechSynthesis.getVoices = () => [suaraOnline, suaraLokal]
    buatAntreanSuara().tambah(panggilan('A-001', 1))
    expect(ucapan[0].voice.name).toBe(suaraLokal.name)
  })

  it('suara online yang gagal (tanpa internet) diulang sekali dengan suara lain dan tidak dipakai lagi', () => {
    window.speechSynthesis.getVoices = () => [suaraOnline]
    const antrean = buatAntreanSuara()
    antrean.tambah(panggilan('A-001', 1))
    antrean.tambah(panggilan('B-001', 2))
    expect(ucapan[0].voice.name).toBe(suaraOnline.name)

    ucapan[0].onerror({ error: 'network' })
    // Panggilan yang sama diulang lebih dulu, tanpa suara online (browser memakai suara id-ID bawaannya).
    expect(ucapan).toHaveLength(2)
    expect(ucapan[1].text).toContain('A, kosong, kosong, satu')
    expect(ucapan[1].voice).toBeUndefined()
    expect(ucapan[1].lang).toBe('id-ID')
    expect(api.post).toHaveBeenCalledWith(
      '/logs/audio-error',
      expect.objectContaining({ code: 'TTS_VOICE_FALLBACK', tiketreg: 'A-001' })
    )

    // Pengulangan juga gagal: tidak diulang lagi, antrean lanjut ke panggilan berikutnya tanpa suara online.
    ucapan[1].onerror({ error: 'synthesis-failed' })
    expect(ucapan).toHaveLength(3)
    expect(ucapan[2].text).toContain('B, kosong, kosong, satu')
    expect(ucapan[2].voice).toBeUndefined()
  })
})

describe('speakIndonesianTts (tombol uji coba suara Manajemen Antrian)', () => {
  it('mengucapkan kalimat lewat antrean tanpa memotong suara lain', async () => {
    const { speakIndonesianTts } = await import('@/lib/tts')
    speakIndonesianTts('Uji coba suara panggilan. Nomor antrian A-033, silakan menuju Loket 01 Pendaftaran.', {
      page: '/dashboard/petugas/antrian',
    })
    expect(ucapan[0].text).toBe(
      'Uji coba suara panggilan. Nomor antrian A, kosong, tiga, tiga, silakan menuju Loket satu Pendaftaran.'
    )
    expect(window.speechSynthesis.cancel).not.toHaveBeenCalled()
    ucapan[0].onend()
  })
})
