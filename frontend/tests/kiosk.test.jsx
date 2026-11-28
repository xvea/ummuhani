import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KioskPilihPoliPage from '@/app/kiosk/daftar/page'
import KioskWelcomePage from '@/app/kiosk/page'

const push = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams('jenis=bpjs'),
}))

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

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
})

describe('Alamat Backend', () => {
  it('halaman Kiosk memanggil Backend lewat alamat relatif, bukan localhost', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: [] } })
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/poli'))
  })
})
