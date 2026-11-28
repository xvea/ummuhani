import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import DashboardShell from '@/components/dashboard/DashboardShell'
import { formatLoket, MENU, menuAktif } from '@/components/dashboard/menu'
import PanelLoketPage from '@/app/dashboard/petugas/page'

let pathname = '/dashboard/petugas'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const petugas = { login: 'siti.loket1', namalengkap: 'Siti Aminah', grupuser: 'petugas', loket: 1 }
const admin = { login: 'admin', namalengkap: 'Administrator', grupuser: 'admin', loket: null }

function sesi(user) {
  api.get.mockResolvedValue({ data: { success: true, data: user } })
}

beforeEach(() => {
  pathname = '/dashboard/petugas'
})

describe('Kerangka dashboard Petugas Loket', () => {
  it('menampilkan menu petugas sesuai Figma', () => {
    sesi(petugas)
    render(<DashboardShell role="petugas">isi</DashboardShell>)
    for (const label of ['Dashboard (Panel Loket)', 'Pendaftaran Pasien', 'Manajemen Antrian', 'Jadwal Dokter']) {
      expect(screen.getByText(label)).toBeTruthy()
    }
    expect(screen.queryByText('Manajemen Pegawai')).toBeNull()
  })

  it('menampilkan nama petugas dan nomor loket dari sesi', async () => {
    sesi(petugas)
    render(<DashboardShell role="petugas">isi</DashboardShell>)
    await waitFor(() => expect(screen.getByText('Siti Aminah')).toBeTruthy())
    expect(screen.getAllByText(/Loket 01/).length).toBeGreaterThan(0)
    expect(api.get).toHaveBeenCalledWith('/auth/me')
  })

  it('menandai menu yang sedang dibuka', () => {
    sesi(petugas)
    render(<DashboardShell role="petugas">isi</DashboardShell>)
    expect(screen.getByText('Dashboard (Panel Loket)').closest('a').getAttribute('aria-current')).toBe('page')
  })

  it('menu yang halamannya belum dibuat tidak bisa diklik', () => {
    sesi(petugas)
    render(<DashboardShell role="petugas">isi</DashboardShell>)
    const pendaftaran = screen.getByText('Pendaftaran Pasien').closest('[aria-disabled]')
    expect(pendaftaran.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Pendaftaran Pasien').closest('a')).toBeNull()
  })

  it('menampilkan isi halaman dan data pengguna untuk halaman di dalamnya', async () => {
    sesi(petugas)
    render(
      <DashboardShell role="petugas">
        <PanelLoketPage />
      </DashboardShell>
    )
    expect(screen.getByText('Dashboard Panel Loket')).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/Selamat bertugas, Siti Aminah/)).toBeTruthy())
  })
})

describe('Kerangka dashboard Admin', () => {
  it('menampilkan menu admin sesuai Figma tanpa label loket', async () => {
    pathname = '/dashboard/admin'
    sesi(admin)
    render(<DashboardShell role="admin">isi</DashboardShell>)
    for (const label of ['Dashboard', 'Rekap Antrian', 'Manajemen Poli', 'Manajemen Pegawai']) {
      expect(screen.getByText(label)).toBeTruthy()
    }
    await waitFor(() => expect(screen.getByText(/Online · Administrator/)).toBeTruthy())
    expect(screen.queryByText(/Loket 0/)).toBeNull()
  })
})

describe('Keluar Sistem', () => {
  const pindah = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('location', { ...window.location, replace: pindah })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('menghapus sesi di Backend lalu memuat ulang halaman login (data halaman lama ikut terhapus)', async () => {
    sesi(petugas)
    api.post.mockResolvedValue({ data: { success: true } })
    render(<DashboardShell role="petugas">isi</DashboardShell>)

    fireEvent.click(screen.getByText('Keluar Sistem'))

    await waitFor(() => expect(pindah).toHaveBeenCalledWith('/login'))
    expect(api.post).toHaveBeenCalledWith('/auth/logout')
  })

  it('tetap kembali ke login walaupun permintaan logout gagal', async () => {
    sesi(petugas)
    api.post.mockRejectedValue(new Error('Network Error'))
    render(<DashboardShell role="petugas">isi</DashboardShell>)

    fireEvent.click(screen.getByText('Keluar Sistem'))

    await waitFor(() => expect(pindah).toHaveBeenCalledWith('/login'))
  })
})

describe('Aturan menu', () => {
  it('Dashboard hanya aktif di alamatnya sendiri, menu lain aktif juga di sub-halaman', () => {
    const [dashboard, pendaftaran] = MENU.petugas.item
    expect(menuAktif('/dashboard/petugas', dashboard, dashboard.href)).toBe(true)
    expect(menuAktif('/dashboard/petugas/pendaftaran', dashboard, dashboard.href)).toBe(false)
    expect(menuAktif('/dashboard/petugas/pendaftaran/baru', pendaftaran, dashboard.href)).toBe(true)
  })

  it('setiap menu berada di bawah dashboard role-nya (sesuai proteksi proxy)', () => {
    for (const [role, { item }] of Object.entries(MENU)) {
      for (const menu of item) expect(menu.href.startsWith(`/dashboard/${role}`)).toBe(true)
    }
  })

  it('nomor loket ditulis dua digit', () => {
    expect(formatLoket(1)).toBe('Loket 01')
    expect(formatLoket(12)).toBe('Loket 12')
    expect(formatLoket(null)).toBeNull()
  })
})
