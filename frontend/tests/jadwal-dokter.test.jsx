import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Activity } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'
import JadwalDokterPage from '@/app/dashboard/petugas/jadwal-dokter/page'

// Jadwal Dokter petugas Chat 9 (Keputusan 7, 10, 26, F36): data asli hanya-baca, sakelar kehadiran hanya untuk
// dokter aktif yang praktik hari ini, tanpa tombol tambah jadwal, penanda koneksi jujur, real-time.

let pathname = '/dashboard/petugas/jadwal-dokter'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const socket = vi.hoisted(() => {
  const handlers = {}
  return {
    handlers,
    connected: false,
    emit: vi.fn(),
    on: vi.fn((event, handler) => {
      ;(handlers[event] ||= []).push(handler)
    }),
    off: vi.fn((event, handler) => {
      handlers[event] = (handlers[event] || []).filter((item) => item !== handler)
    }),
    disconnect: vi.fn(),
    kirim(event, data) {
      for (const handler of handlers[event] || []) handler(data)
    },
  }
})
vi.mock('@/lib/socket', async (importOriginal) => ({
  ...(await importOriginal()),
  createKioskSocket: () => socket,
}))

const petugas = { login: 'siti.loket1', namalengkap: 'Siti Aminah', grupuser: 'petugas', loket: 1 }

const dokter = (kode, nama, poli, extra = {}) => ({
  kodedokter: kode,
  namadokter: nama,
  spesialisasi: 'Spesialis',
  kode_poli: poli,
  poli: { UMUM: 'Poli Umum', ANAK: 'Poli Anak', OBGYN: 'Poli Kandungan', BEDAH: 'Poli Bedah' }[poli],
  aktif: true,
  hadir: true,
  tidak_hadir_tanggal: null,
  praktik_hari_ini: true,
  jadwal: [],
  ...extra,
})

function dataAwal() {
  return {
    tanggal: '2026-12-02',
    hari: 3,
    poli: [
      { kode_poli: 'UMUM', poli: 'Poli Umum', buka: true, kuota_poli: 60, kuota_hari_ini: 40, jumlah_tiket: 22, sisa_kuota: 18 },
      { kode_poli: 'ANAK', poli: 'Poli Anak', buka: true, kuota_poli: null, kuota_hari_ini: 25, jumlah_tiket: 3, sisa_kuota: 22 },
      { kode_poli: 'OBGYN', poli: 'Poli Kandungan', buka: true, kuota_poli: null, kuota_hari_ini: 0, jumlah_tiket: 0, sisa_kuota: 0 },
      { kode_poli: 'BEDAH', poli: 'Poli Bedah', buka: false, kuota_poli: null, kuota_hari_ini: null, jumlah_tiket: 0, sisa_kuota: null },
    ],
    dokter: [
      dokter('DOK-001', 'dr. Rahmat', 'UMUM', {
        jadwal: [1, 2, 3, 4, 5, 6].map((h) => ({ id: h, hari: h, jam_mulai: '08:00', jam_selesai: '14:00', kuota: 40 })),
      }),
      dokter('DOK-002', 'dr. Nabila', 'ANAK', {
        jadwal: [
          { id: 7, hari: 1, jam_mulai: '09:00', jam_selesai: '13:00', kuota: 25 },
          { id: 8, hari: 3, jam_mulai: '09:00', jam_selesai: '13:00', kuota: 25 },
        ],
      }),
      dokter('DOK-003', 'dr. Anisa', 'OBGYN', {
        praktik_hari_ini: false,
        jadwal: [{ id: 11, hari: 2, jam_mulai: '08:00', jam_selesai: '12:30', kuota: 30 }],
      }),
      dokter('DOK-006', 'dr. Bambang', 'BEDAH', {
        aktif: false,
        hadir: false,
        praktik_hari_ini: true,
        jadwal: [{ id: 21, hari: 3, jam_mulai: '08:00', jam_selesai: '15:00', kuota: 20 }],
      }),
    ],
  }
}

let data
let gagal = null
const panggilanDokter = () => api.get.mock.calls.filter(([url]) => url === '/dokter').length

beforeEach(() => {
  data = dataAwal()
  gagal = null
  api.get.mockReset()
  api.patch.mockReset()
  for (const key of Object.keys(socket.handlers)) delete socket.handlers[key]
  socket.connected = false
  api.get.mockImplementation((url) => {
    if (url === '/auth/me') return Promise.resolve({ data: { data: petugas } })
    if (url === '/dokter') return gagal ? Promise.reject(gagal) : Promise.resolve({ data: { data: structuredClone(data) } })
    return Promise.resolve({ data: { data: [] } })
  })
})

function buka(mode) {
  const isi = (
    <KerangkaDashboard role="petugas">
      <JadwalDokterPage />
    </KerangkaDashboard>
  )
  return render(mode ? <Activity mode={mode}>{isi}</Activity> : isi)
}

const baris = (kode) => document.querySelector(`[data-dokter="${kode}"]`)

describe('Jadwal Dokter: data asli hanya-baca', () => {
  it('jam praktik, kuota jadwal, dan tiket poli hari ini dari database (bukan angka 30)', async () => {
    buka()
    await screen.findByText('dr. Rahmat')
    const rahmat = baris('DOK-001')
    expect(rahmat.textContent).toContain('08:00 – 14:00 WIB')
    expect(rahmat.textContent).toContain('Kuota jadwal: 40 pasien')
    expect(rahmat.textContent).toContain('Tiket poli hari ini 22/40')
    expect(rahmat.textContent).toContain('Senin – Sabtu')
    expect(rahmat.textContent).not.toMatch(/\/30 Pasien/)
  })

  it('tab hari bawaan = hari ini dari server; dokter tanpa jadwal hari itu tidak tampil', async () => {
    buka()
    await screen.findByText('dr. Rahmat')
    expect(screen.getByRole('button', { name: 'Rabu (Hari Ini)' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByText('dr. Anisa')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Semua Hari' }))
    expect(await screen.findByText('dr. Anisa')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Senin' }))
    await waitFor(() => expect(screen.queryByText('dr. Anisa')).toBeNull())
    expect(baris('DOK-002').textContent).toContain('09:00 – 13:00 WIB')
    expect(baris('DOK-002').textContent).toContain('Senin · Praktik Senin, Rabu')
  })

  it('tanpa kolom Jam Operasional Poli, tanpa tombol tambah jadwal, keterangan Jadwal & kuota diatur Admin', async () => {
    const { container } = buka()
    await screen.findByText('dr. Rahmat')
    expect(container.textContent).not.toContain('Jam Operasional Poli')
    expect(screen.queryByRole('button', { name: /Tambah Dokter/ })).toBeNull()
    expect(screen.getByText('Jadwal & kuota diatur Admin')).toBeTruthy()
    expect(container.textContent).not.toContain('Display TV Siap')
  })

  it('sakelar hanya untuk dokter aktif yang praktik hari ini', async () => {
    buka()
    await screen.findByText('dr. Rahmat')
    fireEvent.click(screen.getByRole('button', { name: 'Semua Hari' }))
    await screen.findByText('dr. Anisa')
    expect(within(baris('DOK-001')).getByRole('switch')).toBeTruthy()
    expect(within(baris('DOK-003')).queryByRole('switch')).toBeNull()
    expect(baris('DOK-003').textContent).toContain('Tidak praktik hari ini')
    expect(within(baris('DOK-006')).queryByRole('switch')).toBeNull()
    expect(baris('DOK-006').textContent).toContain('Nonaktif – diatur Admin')
  })
})

describe('Jadwal Dokter: menandai kehadiran', () => {
  it('sakelar mengirim PATCH kehadiran, klik ganda hanya satu permintaan, pesan berhasil', async () => {
    let selesai
    api.patch.mockImplementation(
      (_url, body) =>
        new Promise((resolve) => {
          selesai = () => resolve({ data: { data: { ...data.dokter[0], hadir: body.hadir, tidak_hadir_tanggal: '2026-12-02' } } })
        })
    )
    buka()
    await screen.findByText('dr. Rahmat')
    const sakelar = within(baris('DOK-001')).getByRole('switch')
    act(() => {
      fireEvent.click(sakelar)
      fireEvent.click(sakelar)
    })
    expect(api.patch).toHaveBeenCalledTimes(1)
    expect(api.patch).toHaveBeenCalledWith('/dokter/DOK-001/kehadiran', { hadir: false })
    expect(sakelar.textContent).toContain('Menyimpan...')
    data.dokter[0] = { ...data.dokter[0], hadir: false }
    await act(async () => selesai())
    expect(await screen.findByText('Dokter ditandai tidak hadir')).toBeTruthy()
    await waitFor(() => expect(within(baris('DOK-001')).getByRole('switch').getAttribute('aria-checked')).toBe('false'))
    expect(document.querySelector('[data-ringkasan-kehadiran]').textContent).toContain('1 Tidak Hadir')
  })

  it('ditolak Backend (dokter dinonaktifkan Admin) → pesan merah dan data dimuat ulang', async () => {
    api.patch.mockRejectedValue({ response: { status: 409, data: { message: 'dr. Rahmat sedang nonaktif; status dokter diatur Admin' } } })
    buka()
    await screen.findByText('dr. Rahmat')
    const sebelum = panggilanDokter()
    fireEvent.click(within(baris('DOK-001')).getByRole('switch'))
    const galat = await screen.findByText(/sedang nonaktif/)
    expect(galat.closest('[role="alert"]')).toBeTruthy()
    await waitFor(() => expect(panggilanDokter()).toBeGreaterThan(sebelum))
  })
})

describe('Jadwal Dokter: real-time dan koneksi', () => {
  it('perubahan kehadiran dari perangkat lain (poli:status) langsung tampil', async () => {
    buka()
    await screen.findByText('dr. Rahmat')
    data.dokter[1] = { ...data.dokter[1], hadir: false }
    act(() => socket.kirim('poli:status', { actionType: 'kehadiran', dokter: { kodedokter: 'DOK-002', hadir: false } }))
    await waitFor(() => expect(within(baris('DOK-002')).getByRole('switch').getAttribute('aria-checked')).toBe('false'))
  })

  it('penanda koneksi jujur: tersambung hijau, terputus merah, tersambung lagi memuat ulang (F18)', async () => {
    buka()
    await screen.findByText('dr. Rahmat')
    expect(document.querySelector('[data-koneksi]').dataset.koneksi).toBe('menyambung')
    const sebelum = panggilanDokter()
    act(() => socket.kirim('connect'))
    expect(document.querySelector('[data-koneksi]').dataset.koneksi).toBe('tersambung')
    await waitFor(() => expect(panggilanDokter()).toBeGreaterThan(sebelum))
    act(() => socket.kirim('disconnect'))
    expect(document.querySelector('[data-koneksi]').textContent).toContain('Terputus')
  })

  it('gagal muat → kotak merah + Coba Lagi', async () => {
    gagal = new Error('Network Error')
    buka()
    const kotak = await screen.findByTestId('gagal-muat-jadwal')
    gagal = null
    fireEvent.click(within(kotak).getByRole('button', { name: 'Coba Lagi' }))
    expect(await screen.findByText('dr. Rahmat')).toBeTruthy()
  })

  it('pesan tidak muncul lagi setelah pindah halaman lalu kembali (<Activity>)', async () => {
    api.patch.mockResolvedValue({ data: { data: { ...data.dokter[0], hadir: false } } })
    const { rerender } = buka('visible')
    await screen.findByText('dr. Rahmat')
    fireEvent.click(within(baris('DOK-001')).getByRole('switch'))
    await screen.findByText('Dokter ditandai tidak hadir')
    const isi = (
      <KerangkaDashboard role="petugas">
        <JadwalDokterPage />
      </KerangkaDashboard>
    )
    rerender(<Activity mode="hidden">{isi}</Activity>)
    rerender(<Activity mode="visible">{isi}</Activity>)
    await waitFor(() => expect(screen.queryByText('Dokter ditandai tidak hadir')).toBeNull())
  })
})
