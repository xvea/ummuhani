import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KioskPilihPoliPage from '@/app/kiosk/daftar/page'
import KioskWelcomePage from '@/app/kiosk/page'
import KioskTiketPage from '@/app/kiosk/tiket/page'

const push = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('jenis=bpjs&tiket=A-033'),
}))

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
// Socket palsu yang menyimpan handler agar tes bisa meniru event dari Backend.
const socket = vi.hoisted(() => {
  const handlers = {}
  return {
    handlers,
    connected: false,
    emit: vi.fn(),
    on: vi.fn((event, handler) => {
      handlers[event] = handler
    }),
    off: vi.fn(),
    disconnect: vi.fn(),
  }
})
vi.mock('@/lib/socket', async (importOriginal) => ({
  ...(await importOriginal()),
  createKioskSocket: () => socket,
}))

describe('Kiosk 1 - Pilih jenis pasien', () => {
  it('menampilkan pilihan Pasien BPJS dan Pasien Umum', () => {
    api.get.mockResolvedValue({ data: { data: { polies: [] } } })
    render(<KioskWelcomePage />)

    expect(screen.getByText('PASIEN BPJS')).toBeTruthy()
    expect(screen.getByText('PASIEN UMUM')).toBeTruthy()
  })

  it('tombol BPJS dan UMUM membuka halaman pilih poli dengan jenis yang benar', () => {
    api.get.mockResolvedValue({ data: { data: { polies: [] } } })
    render(<KioskWelcomePage />)

    const tombol = screen.getAllByText('Tekan Disini')
    fireEvent.click(tombol[0])
    fireEvent.click(tombol[1])

    expect(push).toHaveBeenNthCalledWith(1, '/kiosk/daftar?jenis=bpjs')
    expect(push).toHaveBeenNthCalledWith(2, '/kiosk/daftar?jenis=umum')
  })

  const ringkasan = (bpjs, umum) => ({ data: { success: true, data: { ringkasan: { bpjs, umum, menunggu: bpjs + umum }, polies: [] } } })

  it('menampilkan jumlah pasien BPJS dan Umum yang sedang menunggu dari GET /api/kiosk', async () => {
    api.get.mockReset()
    api.get.mockResolvedValue(ringkasan(3, 5))
    render(<KioskWelcomePage />)

    await waitFor(() => expect(screen.getByText('3 Org')).toBeTruthy())
    expect(screen.getByText('5 Org')).toBeTruthy()
    expect(api.get).toHaveBeenCalledWith('/kiosk')
  })

  it('jumlah antrian berubah tanpa refresh saat Backend menyiarkan queue:update', async () => {
    api.get.mockReset()
    api.get.mockResolvedValueOnce(ringkasan(1, 0)).mockResolvedValue(ringkasan(2, 4))
    render(<KioskWelcomePage />)
    await waitFor(() => expect(screen.getByText('1 Org')).toBeTruthy())

    await act(async () => {
      socket.handlers['queue:update']({ actionType: 'create' })
    })
    await waitFor(() => expect(screen.getByText('2 Org')).toBeTruthy())
    expect(screen.getByText('4 Org')).toBeTruthy()
  })

  it('bergabung ke ruang kiosk setiap kali tersambung, termasuk setelah koneksi putus', async () => {
    api.get.mockReset()
    api.get.mockResolvedValue(ringkasan(0, 0))
    socket.emit.mockClear()
    render(<KioskWelcomePage />)

    await act(async () => {
      socket.handlers.connect()
    })
    await act(async () => {
      socket.handlers.connect()
    })
    expect(socket.emit.mock.calls.filter(([event]) => event === 'join:kiosk')).toHaveLength(2)
  })
})

describe('Kiosk 2 - Pilih poliklinik', () => {
  // Data dari Backend sudah berurutan: Buka dulu, lalu urutan Admin (Poli Umum = 1, Poli Anak = 2).
  const daftarPoli = [
    { kode_poli: 'UMUM', poli: 'Poli Umum', aktifonline: 1, urutan: 1, deskripsi: 'Poliklinik umum' },
    { kode_poli: 'ANAK', poli: 'Poli Anak', aktifonline: 1, urutan: 2, deskripsi: 'Poliklinik anak' },
    { kode_poli: 'GIGI', poli: 'Poli Gigi', aktifonline: 0, urutan: 3, deskripsi: 'Poliklinik gigi' },
  ]

  it('menampilkan poli sesuai urutan dari backend tanpa diurutkan ulang menurut nama', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: daftarPoli } })
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(screen.getByText('Poli Gigi')).toBeTruthy())

    const urutan = screen.getAllByText(/^Poli (Anak|Umum|Gigi)$/).map((el) => el.textContent)
    expect(urutan).toEqual(['Poli Umum', 'Poli Anak', 'Poli Gigi'])
    expect(screen.getAllByText('BUKA')).toHaveLength(2)
    expect(screen.getAllByText('TUTUP')).toHaveLength(1)
    expect(screen.getByText(/LOKET BUKA: 2 POLI/)).toBeTruthy()
  })

  it('menampilkan pesan kosong bila belum ada poli terdaftar', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } })
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(screen.getByText('Belum ada data poliklinik yang terdaftar.')).toBeTruthy())
  })
  it('mengirim POST /api/antrian saat poli buka diklik dan pindah ke halaman tiket', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/poli') return Promise.resolve({ data: { success: true, data: daftarPoli } })
      return Promise.resolve({ data: { success: true, data: { polies: [{ kode_poli: 'UMUM', totalMenunggu: 5 }] } } })
    })
    api.post.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          tiketreg: 'A-033',
          noantripoli: 33,
          poli: 'UMUM',
          jenisantrian: 'BPJS',
          poliRef: { kode_poli: 'UMUM', poli: 'Poli Umum' },
        },
      },
    })

    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())

    fireEvent.click(screen.getByText('Poli Umum'))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/antrian', {
        poli: 'UMUM',
        jenisantrian: 'BPJS',
      })
      expect(push).toHaveBeenCalledWith('/kiosk/tiket?tiket=A-033')
    })
  })

  it('menampilkan modal error bila POLI_FULL dikembalikan oleh backend', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: daftarPoli } })
    api.post.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          success: false,
          message: 'Kuota antrian poli hari ini sudah penuh',
          details: { code: 'POLI_FULL' },
        },
      },
    })

    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())

    fireEvent.click(screen.getByText('Poli Umum'))

    await waitFor(() => {
      expect(screen.getByText('Kuota Antrian Penuh')).toBeTruthy()
      expect(screen.getByText('Kuota antrian poli hari ini sudah penuh')).toBeTruthy()
    })
  })
})

describe('Kiosk 3 - Tiket Tercetak', () => {
  it('menampilkan detail tiket dari sessionStorage dan tombol selesai kembali ke /kiosk', () => {
    window.sessionStorage.setItem(
      'kiosk_last_ticket',
      JSON.stringify({
        tiketreg: 'A-033',
        nama_poli: 'Poli Penyakit Dalam',
        nama_dokter: 'dr. Farhan, Sp.PD',
        loket: 2,
        sisa_antrian: 4,
        jenis_pasien: 'BPJS',
      })
    )

    render(<KioskTiketPage />)

    expect(screen.getAllByText('A-033').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('PASIEN BPJS KESEHATAN')).toBeTruthy()
    expect(screen.getByText('POLI PENYAKIT DALAM')).toBeTruthy()
    expect(screen.getByText('4 Pasien Menunggu')).toBeTruthy()

    fireEvent.click(screen.getByText('SELESAI / AMBIL TIKET SEKARANG'))
    expect(push).toHaveBeenCalledWith('/kiosk')
  })
})

describe('Alamat Backend', () => {
  it('halaman Kiosk memanggil Backend lewat alamat relatif, bukan localhost', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } })
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/poli'))
  })
})
