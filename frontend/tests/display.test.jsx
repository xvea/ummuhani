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
  // Jawaban per alamat: /antrian/display dari antrean jawaban tes, /kiosk (dokter hadir per poli) dari dataKiosk.
  antreanDisplay.length = 0
  displayTetap = null
  dataKiosk = { polies: [] }
  api.get.mockReset()
  api.get.mockImplementation((url) => {
    if (url === '/kiosk') return Promise.resolve({ data: { success: true, data: dataKiosk } })
    const jawaban = antreanDisplay.length ? antreanDisplay.shift() : displayTetap
    return Promise.resolve(jawaban ?? { data: { success: true, data: { polies: [] } } })
  })
})

const antreanDisplay = []
let displayTetap = null
let dataKiosk = { polies: [] }
const jawabDisplaySekali = (jawaban) => antreanDisplay.push(jawaban)
const jawabDisplay = (jawaban) => {
  displayTetap = jawaban
}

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
    jawabDisplaySekali(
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
    jawabDisplaySekali(respons([poliUmum]))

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
    jawabDisplaySekali(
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
    jawabDisplaySekali(respons([poliUmum, poliAnak], antrian('A-001', 'UMUM', 1)))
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
    jawabDisplaySekali(respons([poliUmum, poliAnak]))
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
    jawabDisplaySekali(respons([poliUmum]))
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
    jawabDisplaySekali(respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }]))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('DILAYANI')).toBeTruthy())

    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'done', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'done' } })
    })

    await waitFor(() => expect(screen.queryByText('DILAYANI')).toBeNull())
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('nomor besar yang dilewati dihapus dari tampilan utama dan diganti panggilan aktif loket lain (SRS AD #6)', async () => {
    jawabDisplaySekali(
      respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('A-001', 'UMUM', 1))
    )
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 1')).toBeTruthy())

    jawabDisplay(respons([poliUmum, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('B-001', 'ANAK', 2)))
    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'skip', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'skipped' } })
    })
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy())
    expect(screen.queryByText('A-001')).toBeNull()
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled()
  })

  it('nomor Batal tanpa panggilan lain: nomor besar kosong dengan keterangan menunggu panggilan', async () => {
    jawabDisplaySekali(respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }], antrian('A-001', 'UMUM', 1)))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 1')).toBeTruthy())

    jawabDisplay(respons([poliUmum], null))
    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'cancel', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'cancelled' } })
    })
    await waitFor(() => expect(screen.getByText('→ MENUNGGU PANGGILAN BERIKUTNYA')).toBeTruthy())
    expect(screen.queryByText('DILAYANI')).toBeNull()
  })

  it('nomor dilewati yang bukan nomor besar tidak mengubah tampilan utama', async () => {
    jawabDisplaySekali(
      respons([{ ...poliUmum, currentQueue: antrian('A-001', 'UMUM', 1) }, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('B-001', 'ANAK', 2))
    )
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy())
    jawabDisplay(respons([poliUmum, { ...poliAnak, currentQueue: antrian('B-001', 'ANAK', 2) }], antrian('B-001', 'ANAK', 2)))
    await act(async () => {
      mockSocket.trigger('queue:update', { actionType: 'skip', queue: { ...antrian('A-001', 'UMUM', 1), status_pendaftaran: 'skipped' } })
    })
    await new Promise((r) => setTimeout(r, 600))
    expect(screen.getByText('→ MENUJU KE LOKET 2')).toBeTruthy()
  })

  it('nomor yang kembali ke antrean (Keputusan 21) muncul sebagai nomor berikutnya di kartu poli', async () => {
    const a005 = { tiketreg: 'A-005', noantripoli: 5, poli: 'UMUM', status_pendaftaran: 'waiting' }
    jawabDisplaySekali(respons([{ ...poliUmum, totalMenunggu: 1, waitingQueue: [a005] }]))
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
    jawabDisplaySekali(respons([poliUmum]))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('ONLINE')).toBeTruthy())

    await act(async () => mockSocket.trigger('disconnect'))
    expect(screen.getByText('TERPUTUS')).toBeTruthy()

    // Selama terputus, loket memanggil A-002; data harus benar setelah tersambung lagi.
    jawabDisplaySekali(respons([{ ...poliUmum, currentQueue: antrian('A-002', 'UMUM', 3) }], antrian('A-002', 'UMUM', 3)))
    await act(async () => mockSocket.trigger('connect'))

    expect(mockSocket.emit.mock.calls.filter(([event]) => event === 'join:display')).toHaveLength(2)
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 3')).toBeTruthy())
    expect(screen.getByText('ONLINE')).toBeTruthy()
  })

  it('penanda koneksi berwarna hijau saat ONLINE dan merah saat TERPUTUS, sama seperti Kiosk', async () => {
    jawabDisplaySekali(respons([poliUmum]))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('ONLINE')).toBeTruthy())
    expect(screen.getByText('ONLINE').className).toContain('timbul-hijau')

    await act(async () => mockSocket.trigger('disconnect'))
    expect(screen.getByText('TERPUTUS').className).toContain('timbul-merah')
  })

  it('kotak jam, tujuan poliklinik, dan lokasi pemeriksaan memakai kotak timbul agar tidak menyatu dengan latar putih', async () => {
    jawabDisplaySekali(respons([poliUmum], antrian('A-001', 'UMUM', 1)))
    await bukaDisplay()
    await waitFor(() => expect(screen.getByText('→ MENUJU KE LOKET 1')).toBeTruthy())

    expect(screen.getByText(/\d{2}:\d{2}:\d{2} WIB/).closest('.kotak-timbul')).toBeTruthy()
    expect(screen.getByText('TUJUAN POLIKLINIK & DOKTER').closest('.kotak-timbul')).toBeTruthy()
    expect(screen.getByText('LOKASI PEMERIKSAAN').closest('.kotak-timbul')).toBeTruthy()
  })

  it('suara diblokir browser: muncul AKTIFKAN AUDIO, panggilan diputar setelah disentuh dan error dicatat', async () => {
    jawabDisplaySekali(respons([poliAnak]))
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

describe('Display mengikuti data Admin (F38, Chat 10)', () => {
  const dokterKiosk = (kode, nama, hadir = true) => ({
    kode_poli: kode,
    dokter: [{ kodedokter: `D-${kode}`, namadokter: nama, hadir, jam_mulai: '00:00', jam_selesai: '23:59' }],
  })

  it('kartu poli memakai nama dokter yang hadir dari data Admin, bukan "Dokter Poli Umum"', async () => {
    dataKiosk = { polies: [dokterKiosk('UMUM', 'dr. Rahmat Hidayat'), dokterKiosk('ANAK', 'dr. Nabila', false)] }
    jawabDisplaySekali(respons([poliUmum, poliAnak]))
    await bukaDisplay()
    await waitFor(() => expect(document.querySelector('[data-dokter-display="UMUM"]').textContent).toBe('dr. Rahmat Hidayat'))
    // Dokter yang ditandai tidak hadir tidak ditampilkan; poli dilayani dokter jaga.
    expect(document.querySelector('[data-dokter-display="ANAK"]').textContent).toBe('Dokter jaga poliklinik')
    expect(document.body.textContent).not.toContain('Dokter Poli Umum')
  })

  it('tanpa tulisan contoh: lokasi kosong tidak diganti "Lantai 1", tanpa penghitung waktu video palsu', async () => {
    jawabDisplaySekali(respons([{ ...poliUmum, lokasi: null }]))
    await bukaDisplay()
    await waitFor(() => expect(document.querySelector('[data-dokter-display="UMUM"]')).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/Lantai 1|03:45 \/ 05:20|RUANG PENDAFTARAN/)
    expect(document.body.textContent).toMatch(/1 \/ 3/)
  })

  it('perubahan kehadiran dokter (poli:status) memuat ulang nama dokter di Display', async () => {
    dataKiosk = { polies: [dokterKiosk('UMUM', 'dr. Rahmat Hidayat')] }
    jawabDisplay(respons([poliUmum]))
    await bukaDisplay()
    await waitFor(() => expect(document.querySelector('[data-dokter-display="UMUM"]').textContent).toBe('dr. Rahmat Hidayat'))
    dataKiosk = { polies: [dokterKiosk('UMUM', 'dr. Rahmat Hidayat', false)] }
    await act(async () => {
      mockSocket.trigger('poli:status', { actionType: 'kehadiran', poli: { kode_poli: 'UMUM' } })
    })
    await waitFor(() => expect(document.querySelector('[data-dokter-display="UMUM"]').textContent).toBe('Dokter jaga poliklinik'), { timeout: 3000 })
  })
})

describe('Display: siaran poli tanpa data lengkap (temuan Chat 10)', () => {
  it('siaran kehadiran dokter tidak menghapus kartu poli dari TV', async () => {
    jawabDisplay(respons([poliUmum, poliAnak]))
    await bukaDisplay()
    await waitFor(() => expect(document.querySelector('[data-dokter-display="ANAK"]')).toBeTruthy())
    await act(async () => {
      mockSocket.trigger('poli:update', { actionType: 'kehadiran', poli: { kode_poli: 'ANAK' }, dokter: { kodedokter: 'D', hadir: false } })
    })
    expect(document.querySelector('[data-dokter-display="ANAK"]')).toBeTruthy()
  })

  it('buka semua / urutan (kode_poli kosong) memuat ulang daftar poli dari server', async () => {
    jawabDisplay(respons([poliUmum]))
    await bukaDisplay()
    await waitFor(() => expect(document.querySelector('[data-dokter-display="UMUM"]')).toBeTruthy())
    jawabDisplay(respons([poliAnak, poliUmum]))
    await act(async () => {
      mockSocket.trigger('poli:update', { actionType: 'status', poli: { kode_poli: null, semua: true } })
    })
    await waitFor(() => expect(document.querySelector('[data-dokter-display="ANAK"]')).toBeTruthy(), { timeout: 3000 })
  })
})
