import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DisplayPage from '@/app/display/page'
import api from '@/lib/api'

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

// Socket palsu: menyimpan semua handler per event agar tes bisa meniru siaran Backend dan koneksi putus-sambung.
const mockSocket = vi.hoisted(() => {
  const handlers = {}
  return {
    handlers,
    connected: false,
    emit: vi.fn(),
    on: vi.fn((event, cb) => {
      ;(handlers[event] ??= []).push(cb)
    }),
    off: vi.fn((event, cb) => {
      handlers[event] = (handlers[event] ?? []).filter((h) => h !== cb)
    }),
    disconnect: vi.fn(),
    trigger(event, payload) {
      for (const cb of [...(handlers[event] ?? [])]) cb(payload)
    },
  }
})
vi.mock('@/lib/socket', async (importOriginal) => ({
  ...(await importOriginal()),
  createKioskSocket: () => mockSocket,
}))

// Web Speech API palsu: mencatat kalimat yang diucapkan.
const diucapkan = []
class UtterancePalsu {
  constructor(text) {
    this.text = text
  }
}

beforeEach(() => {
  for (const key of Object.keys(mockSocket.handlers)) delete mockSocket.handlers[key]
  diucapkan.length = 0
  globalThis.SpeechSynthesisUtterance = UtterancePalsu
  window.speechSynthesis = {
    speak: vi.fn((utterance) => {
      diucapkan.push(utterance.text)
      setTimeout(() => utterance.onend?.(), 0)
    }),
    cancel: vi.fn(),
    resume: vi.fn(),
    getVoices: () => [],
  }
  api.post.mockResolvedValue({ data: { success: true } })
})

afterEach(() => {
  delete window.speechSynthesis
  delete globalThis.SpeechSynthesisUtterance
})

const poliUmum = {
  kode_poli: 'UMUM',
  poli: 'Poli Umum',
  aktifonline: 1,
  urutan: 1,
  lokasi: 'Lantai 1',
  currentQueue: null,
  totalMenunggu: 1,
}
const poliAnak = {
  kode_poli: 'ANAK',
  poli: 'Poli Anak',
  aktifonline: 1,
  urutan: 2,
  lokasi: 'Lantai 2',
  currentQueue: null,
  totalMenunggu: 1,
}

const respons = (polies, panggilanTerakhir = null) => ({
  data: { success: true, data: { tanggal: '2026-11-29', panggilanTerakhir, loket: [], totalMenunggu: 0, polies } },
})

// Data antrean di siaran Display: hanya data umum, tanpa nama pasien/poliRef/dokterRef (B13).
const antrian = (tiketreg, poli, loket, jumlah_panggil = 1) => ({
  tiketreg,
  noantripoli: Number(tiketreg.slice(-3)),
  poli,
  status_pendaftaran: 'called',
  loket,
  jumlah_panggil,
})
const suara = (tiketreg, poli, loket, jumlah_panggil = 1, actionType = 'call') => ({
  actionType,
  ...antrian(tiketreg, poli, loket, jumlah_panggil),
  nomor_tiket: tiketreg,
  text: `Nomor antrian ${tiketreg}, silakan menuju Loket ${String(loket).padStart(2, '0')}`,
})

async function bukaDisplay() {
  render(<DisplayPage />)
  await act(async () => {
    mockSocket.trigger('connect')
  })
}

describe('Display TV Real-Time (/display)', () => {
  it('memuat data awal /antrian/display saat socket connect dan merender kartu poli terbuka', async () => {
    api.get.mockResolvedValueOnce(
      respons([
        { ...poliUmum, currentQueue: { tiketreg: 'A-033', poli: 'UMUM', loket: 1 }, totalMenunggu: 2 },
        { kode_poli: 'GIGI', poli: 'Poli Gigi', aktifonline: 0, urutan: 2, currentQueue: null, totalMenunggu: 0 },
      ])
    )

    await bukaDisplay()

    await waitFor(() => {
      expect(mockSocket.emit).toHaveBeenCalledWith('join:display')
      expect(api.get).toHaveBeenCalledWith('/antrian/display')
      expect(screen.getByText('Poli Umum')).toBeTruthy()
      expect(screen.queryByText('Poli Gigi')).toBeNull()
      expect(screen.getAllByText('A-033').length).toBeGreaterThanOrEqual(1)
    })
  })

  it('memperbarui panggilan aktif secara real-time saat menerima event queue:update dan queue:tts', async () => {
    api.get.mockResolvedValueOnce(respons([poliUmum]))

    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())

    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'call', queue: antrian('A-034', 'UMUM', 2) })
      mockSocket.trigger('queue:tts', suara('A-034', 'UMUM', 2))
    })

    await waitFor(() => {
      expect(screen.getAllByText('A-034').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('PANGGILAN BARU')).toBeTruthy()
      expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy()
    })
  })

  it('nomor besar memakai panggilan terbaru dari Backend, bukan panggilan poli pertama', async () => {
    api.get.mockResolvedValueOnce(
      respons(
        [
          { ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) },
          { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) },
        ],
        antrian('B-001', 'ANAK', 2)
      )
    )
    await bukaDisplay()

    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy())
    expect(screen.getByText('POLI ANAK')).toBeTruthy()
  })

  it('nama poli dan lokasi diambil dari daftar poli karena siaran tidak memuat data poli/pasien', async () => {
    api.get.mockResolvedValueOnce(respons([poliUmum, poliAnak], antrian('A-001', 'UMUM', 1)))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('POLI UMUM')).toBeTruthy())

    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'call', queue: antrian('B-001', 'ANAK', 2) })
      mockSocket.trigger('queue:tts', suara('B-001', 'ANAK', 2))
    })

    await waitFor(() => expect(screen.getByText('POLI ANAK')).toBeTruthy())
    expect(screen.getByText('LANTAI 2')).toBeTruthy()
    expect(screen.queryByText('POLI UMUM')).toBeNull()
  })

  it('suara memakai kalimat nomor + loket, dan dua panggilan diputar bergiliran tanpa saling memotong', async () => {
    api.get.mockResolvedValueOnce(respons([poliUmum, poliAnak]))
    await bukaDisplay()

    await act(async () => {
      mockSocket.trigger('queue:tts', suara('A-001', 'UMUM', 1))
      mockSocket.trigger('queue:tts', suara('B-001', 'ANAK', 2))
    })

    await waitFor(() =>
      expect(diucapkan).toEqual([
        'Nomor antrian A, kosong, kosong, satu, silakan menuju Loket satu',
        'Nomor antrian B, kosong, kosong, satu, silakan menuju Loket dua',
      ])
    )
    expect(window.speechSynthesis.cancel).not.toHaveBeenCalled()
  })

  it('panggil ulang diputar lagi, siaran yang sama persis tidak diputar dua kali', async () => {
    api.get.mockResolvedValueOnce(respons([poliUmum]))
    await bukaDisplay()

    await act(async () => {
      mockSocket.trigger('queue:tts', suara('A-001', 'UMUM', 1))
      mockSocket.trigger('queue:tts', suara('A-001', 'UMUM', 1))
    })
    await waitFor(() => expect(diucapkan).toHaveLength(1))

    await act(async () => mockSocket.trigger('queue:tts', suara('A-001', 'UMUM', 2, 'recall')))
    await waitFor(() => expect(diucapkan).toHaveLength(2))
  })

  it('selesai/lewati mengubah kartu poli tanpa suara', async () => {
    api.get.mockResolvedValueOnce(respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }]))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('DILAYANI')).toBeTruthy())

    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'done', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'done' } })
    })

    await waitFor(() => expect(screen.queryByText('DILAYANI')).toBeNull())
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('nomor besar yang dilewati dihapus dari tampilan utama dan diganti panggilan aktif loket lain (SRS AD #6)', async () => {
    api.get.mockResolvedValueOnce(
      respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('A-001', 'UMUM', 1))
    )
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 1')).toBeTruthy())

    api.get.mockResolvedValue(respons([poliUmum, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('B-001', 'ANAK', 2)))
    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'skip', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'skipped' } })
    })
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy())
    expect(screen.queryByText('A-001')).toBeNull()
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('nomor Batal tanpa panggilan lain: nomor besar kosong dengan keterangan menunggu panggilan', async () => {
    api.get.mockResolvedValueOnce(respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }], antrian('A-001', 'UMUM', 1)))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 1')).toBeTruthy())

    api.get.mockResolvedValue(respons([poliUmum], null))
    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'cancel', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'cancelled' } })
    })
    await waitFor(() => expect(screen.getByText('→ MENUNGGU PANGGILAN BERIKUTNYA')).toBeTruthy())
    expect(screen.queryByText('DILAYANI')).toBeNull()
  })

  it('nomor dilewati yang bukan nomor besar tidak mengubah tampilan utama', async () => {
    api.get.mockResolvedValueOnce(
      respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('B-001', 'ANAK', 2))
    )
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy())
    api.get.mockResolvedValue(respons([poliUmum, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('B-001', 'ANAK', 2)))
    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'skip', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'skipped' } })
    })
    await new Promise((r) => setTimeout(r, 600))
    expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy()
  })

  it('nomor yang kembali ke antrean (Keputusan 21) muncul sebagai nomor berikutnya di kartu poli', async () => {
    const a005 = { tiketreg: 'A-005', noantripoli: 5, poli: 'UMUM', status_pendaftaran: 'waiting' }
    api.get.mockResolvedValueOnce(respons([{ ...poliUmum, totalMenunggu: 1, waitingQueue: [a005] }]))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('Berikutnya: A-005')).toBeTruthy())
    api.get.mockImplementation(() => new Promise(() => {}))
    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'return', queue: { ...antrian('A-001', 'UMUM', null), status_pendaftaran: 'waiting' } })
    })
    // Nomor yang kembali memakai urutan aslinya, jadi menjadi nomor berikutnya di poli itu.
    expect(screen.getByText('Berikutnya: A-001')).toBeTruthy()
  })

  it('koneksi putus lalu tersambung lagi: bergabung ulang ke ruang display dan data dimuat ulang', async () => {
    api.get.mockResolvedValueOnce(respons([poliUmum]))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('ONLINE')).toBeTruthy())

    await act(async () => mockSocket.trigger('disconnect'))
    expect(screen.getByText('TERPUTUS')).toBeTruthy()

    // Selama terputus, loket memanggil A-002; data harus benar setelah tersambung lagi.
    api.get.mockResolvedValueOnce(respons([{ ...poliUmum, currentQueue: antrian('A-002', 'UMUM', 3) }], antrian('A-002', 'UMUM', 3)))
    await act(async () => mockSocket.trigger('connect'))

    expect(mockSocket.emit.mock.calls.filter(([event]) => event === 'join:display')).toHaveLength(2)
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 3')).toBeTruthy())
    expect(screen.getByText('ONLINE')).toBeTruthy()
  })

  it('penanda koneksi berwarna hijau saat ONLINE dan merah saat TERPUTUS, sama seperti Kiosk', async () => {
    api.get.mockResolvedValueOnce(respons([poliUmum]))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('ONLINE')).toBeTruthy())
    expect(screen.getByText('ONLINE').className).toContain('timbul-hijau')

    await act(async () => mockSocket.trigger('disconnect'))
    expect(screen.getByText('TERPUTUS').className).toContain('timbul-merah')
  })

  it('kotak jam, tujuan poliklinik, dan lokasi pemeriksaan memakai kotak timbul agar tidak menyatu dengan latar putih', async () => {
    api.get.mockResolvedValueOnce(respons([poliUmum], antrian('A-001', 'UMUM', 1)))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 1')).toBeTruthy())

    expect(screen.getByText(/\d{2}:\d{2}:\d{2} WIB/).closest('.kotak-timbul')).toBeTruthy()
    expect(screen.getByText('TUJUAN POLIKLINIK & DOKTER').closest('.kotak-timbul')).toBeTruthy()
    expect(screen.getByText('LOKASI PEMERIKSAAN').closest('.kotak-timbul')).toBeTruthy()
  })

  it('suara diblokir browser: muncul AKTIFKAN AUDIO, panggilan diputar setelah disentuh dan error dicatat', async () => {
    api.get.mockResolvedValueOnce(respons([poliAnak]))
    let blokir = true
    window.speechSynthesis.speak = vi.fn((utterance) => {
      if (blokir) return setTimeout(() => utterance.onerror?.({ error: 'not-allowed' }), 0)
      diucapkan.push(utterance.text)
      setTimeout(() => utterance.onend?.(), 0)
    })
    await bukaDisplay()

    await act(async () => mockSocket.trigger('queue:tts', suara('B-009', 'ANAK', 2)))
    const tombol = await screen.findByRole('button', { name: /AKTIFKAN AUDIO/i })
    expect(api.post).toHaveBeenCalledWith('/logs/audio-error', expect.objectContaining({ code: 'TTS_BLOCKED', tiketreg: 'B-009' }))

    blokir = false
    fireEvent.click(tombol)
    await waitFor(() => expect(diucapkan).toEqual(['Nomor antrian B, kosong, kosong, sembilan, silakan menuju Loket dua']))
    expect(screen.getByRole('button', { name: /AUDIO AKTIF/i })).toBeTruthy()
  })
})
