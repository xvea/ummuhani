import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Activity } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'
import AdminDashboardPage from '@/app/dashboard/admin/page'
import ManajemenPoliPage from '@/app/dashboard/admin/poli/page'

// Admin Chat 10 (FR-06, AD #9, Keputusan 10, F38, B9): Dashboard monitoring dan Manajemen Poli + dokter/jadwal.

let pathname = '/dashboard/admin/poli'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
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

const admin = { login: 'admin', namalengkap: 'Administrator', grupuser: 'admin', loket: null }
const poli = (kode, nama, urutan, aktifonline = 1, extra = {}) => ({
  kode_poli: kode,
  poli: nama,
  urutan,
  aktifonline,
  huruf_antrian: kode[0],
  kuota: 40,
  lokasi: 'Lantai 1',
  deskripsi: `Deskripsi ${nama}`,
  ikon: null,
  jumlah_antrian_hari_ini: 0,
  ...extra,
})
const t = (menit) => `2026-12-02T01:${String(menit).padStart(2, '0')}:00.000Z`

let data
let gagal = null
beforeEach(() => {
  pathname = '/dashboard/admin/poli'
  gagal = null
  data = {
    poli: [poli('UMUM', 'Poli Umum', 1), poli('ANAK', 'Poli Anak', 2), poli('MATA', 'Poli Mata', 3, 0)],
    dokter: [
      { kodedokter: 'DOK-001', namadokter: 'dr. Rahmat', spesialisasi: 'Umum', kode_poli: 'UMUM', poli: 'Poli Umum', aktif: true, hadir: true, praktik_hari_ini: true, jadwal: [{ id: 1, hari: 3, jam_mulai: '08:00', jam_selesai: '14:00', kuota: 40 }] },
      { kodedokter: 'DOK-002', namadokter: 'dr. Nabila', spesialisasi: 'Anak', kode_poli: 'ANAK', poli: 'Poli Anak', aktif: true, hadir: false, praktik_hari_ini: true, jadwal: [] },
    ],
    antrian: [
      { noindex: 1, tiketreg: 'A-001', poli: 'UMUM', poliRef: { poli: 'Poli Umum' }, jenisantrian: 'BPJS', status_pendaftaran: 'done', task: { task1: t(0), task2: t(10), task3: t(15) } },
      { noindex: 2, tiketreg: 'A-002', poli: 'UMUM', poliRef: { poli: 'Poli Umum' }, jenisantrian: 'UMUM', status_pendaftaran: 'called', loket: 2, waktu_dipanggil: t(12), task: { task1: t(1), task2: t(12) } },
      { noindex: 3, tiketreg: 'B-001', poli: 'ANAK', poliRef: { poli: 'Poli Anak' }, jenisantrian: 'BPJS', status_pendaftaran: 'waiting', pasien: null, task: { task1: t(3) } },
    ],
  }
  for (const k of Object.keys(socket.handlers)) delete socket.handlers[k]
  for (const fn of ['get', 'post', 'put', 'patch', 'delete']) api[fn].mockReset()
  api.get.mockImplementation((url) => {
    if (url === '/auth/me') return Promise.resolve({ data: { data: admin } })
    if (gagal) return Promise.reject(gagal)
    if (url === '/admin/poli') return Promise.resolve({ data: { data: structuredClone(data.poli) } })
    if (url === '/admin/dokter' || url === '/dokter') return Promise.resolve({ data: { data: { hari: 3, dokter: structuredClone(data.dokter) } } })
    if (url === '/antrian') return Promise.resolve({ data: { data: structuredClone(data.antrian) } })
    return Promise.resolve({ data: { data: [] } })
  })
})

function buka(Halaman, mode) {
  const isi = (
    <KerangkaDashboard role="admin">
      <Halaman />
    </KerangkaDashboard>
  )
  return render(mode ? <Activity mode={mode}>{isi}</Activity> : isi)
}
const baris = (kode) => document.querySelector(`[data-poli="${kode}"]`)

describe('Dashboard Admin (FR-06)', () => {
  beforeEach(() => {
    pathname = '/dashboard/admin'
  })

  it('ringkasan, volume per poli, status poli, dan tiket terbaru dari data nyata (Admin membaca antrian – B9)', async () => {
    buka(AdminDashboardPage)
    await waitFor(() => expect(document.querySelector('[data-kartu="TOTAL ANTRIAN TERBIT"]').textContent).toContain('3'))
    expect(document.querySelector('[data-kartu="SELESAI DI LOKET"]').textContent).toContain('33.3% dari tiket terbit')
    expect(document.querySelector('[data-kartu="ANTRIAN MENUNGGU"]').textContent).toContain('Rata-rata tunggu: 11 menit')
    expect(document.querySelector('[data-volume-poli="UMUM"]').textContent).toContain('2 Pasien')
    const umum = document.querySelector('[data-status-poli="UMUM"]')
    expect(umum.textContent).toContain('A-002')
    expect(umum.textContent).toContain('LOKET 02')
    expect(umum.textContent).toContain('dr. Rahmat')
    expect(document.querySelector('[data-status-poli="ANAK"]').textContent).toContain('Dokter jaga poliklinik')
    expect(document.querySelector('[data-status-poli="MATA"]')).toBeNull()
    const tabel = screen.getByText('Antrian Terbaru Terbit').closest('.kotak-timbul')
    expect(within(tabel).getAllByRole('row')[1].textContent).toContain('B-001')
    expect(document.body.textContent).not.toMatch(/\+12\.4%|Speaker|Live Real-time Feed|per 15 detik|SIMRS/)
  })

  it('tiket baru dari siaran langsung menambah angka; tersambung lagi memuat ulang', async () => {
    buka(AdminDashboardPage)
    await waitFor(() => expect(document.querySelector('[data-kartu="TOTAL ANTRIAN TERBIT"]').textContent).toContain('3'))
    act(() => socket.kirim('queue:update', { actionType: 'create', queue: { noindex: 4, tiketreg: 'A-003', poli: 'UMUM', status_pendaftaran: 'waiting', task: {} } }))
    expect(document.querySelector('[data-kartu="TOTAL ANTRIAN TERBIT"]').textContent).toContain('4')
    const sebelum = api.get.mock.calls.filter(([u]) => u === '/antrian').length
    act(() => socket.kirim('connect'))
    expect(document.querySelector('[data-koneksi]').dataset.koneksi).toBe('tersambung')
    await waitFor(() => expect(api.get.mock.calls.filter(([u]) => u === '/antrian').length).toBeGreaterThan(sebelum))
  })

  it('gagal muat → kotak merah, angka "–"', async () => {
    gagal = new Error('Network Error')
    buka(AdminDashboardPage)
    expect(await screen.findByTestId('gagal-muat-dashboard')).toBeTruthy()
    expect(document.querySelector('[data-kartu="TOTAL ANTRIAN TERBIT"]').textContent).toContain('–')
  })
})

describe('Manajemen Poli: poliklinik', () => {
  it('tabel poli: urutan, status, tiket vs kuota, selesai, menunggu, dokter', async () => {
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    expect(baris('UMUM').textContent).toMatch(/Kuota: 40/)
    expect(baris('UMUM').textContent).toContain('dr. Rahmat')
    expect(within(baris('MATA')).getByRole('switch').getAttribute('aria-checked')).toBe('false')
    expect(document.querySelector('[data-kartu="POLI BEROPERASI"]').textContent).toContain('2 / 3')
  })

  it('tambah poli: isian kosong ditandai merah tanpa permintaan; galat Backend tampil per isian', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Huruf antrian G sudah dipakai poli lain', details: { fields: { huruf_antrian: 'sudah dipakai' } } } } })
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '+ Tambah Poliklinik' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Poliklinik' }))
    expect(within(dialog).getByText('Kode poli wajib diisi')).toBeTruthy()
    expect(within(dialog).getByText('Nama poliklinik wajib diisi')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByLabelText(/Kode Poli/), { target: { value: 'gigi' } })
    fireEvent.change(within(dialog).getByLabelText(/Nama Poliklinik/), { target: { value: 'Poli Gigi' } })
    fireEvent.change(within(dialog).getByLabelText(/Huruf Antrian/), { target: { value: 'g' } })
    fireEvent.change(within(dialog).getByLabelText(/Ikon di Kiosk/), { target: { value: 'gigi' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Poliklinik' }))
    expect(await within(dialog).findByText('Huruf antrian sudah dipakai')).toBeTruthy()
    expect(api.post).toHaveBeenCalledWith('/admin/poli', expect.objectContaining({ kode_poli: 'GIGI', huruf_antrian: 'G', ikon: 'gigi', kuota: null }))
    api.post.mockResolvedValueOnce({ data: { data: { poli: 'Poli Gigi', huruf_antrian: 'H' } } })
    fireEvent.change(within(dialog).getByLabelText(/Huruf Antrian/), { target: { value: 'h' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Poliklinik' }))
    expect(await screen.findByText('Poliklinik ditambahkan')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('buka/tutup satu poli, klik ganda hanya satu permintaan', async () => {
    let selesai
    api.patch.mockImplementation(() => new Promise((r) => (selesai = () => r({ data: { data: {} } }))))
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('MATA')).toBeTruthy())
    const sakelar = within(baris('MATA')).getByRole('switch')
    act(() => {
      fireEvent.click(sakelar)
      fireEvent.click(sakelar)
    })
    expect(api.patch).toHaveBeenCalledTimes(1)
    expect(api.patch).toHaveBeenCalledWith('/admin/poli/MATA/status', { aktifonline: 1 })
    await act(async () => selesai())
    expect(await screen.findByText('Poli dibuka')).toBeTruthy()
  })

  it('urutan Kiosk: turunkan poli mengirim daftar kode baru; dikunci saat ada pencarian', async () => {
    api.put.mockResolvedValue({ data: { data: [] } })
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Naikkan Poli Umum' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Turunkan Poli Umum' }))
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/admin/poli/urutan', { urutan: ['ANAK', 'UMUM', 'MATA'] }))
    fireEvent.change(screen.getByPlaceholderText('Cari nama poli atau kode...'), { target: { value: 'poli' } })
    expect(screen.getByRole('button', { name: 'Turunkan Poli Umum' }).disabled).toBe(true)
  })

  it('hapus poli lewat konfirmasi; Batal tidak menghapus; ditolak Backend (histori) tampil merah', async () => {
    api.delete.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Poli masih memiliki histori pendaftaran dan tidak dapat dihapus' } } })
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    fireEvent.click(within(baris('UMUM')).getByRole('button', { name: 'Hapus' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batal' }))
    expect(api.delete).not.toHaveBeenCalled()
    fireEvent.click(within(baris('UMUM')).getByRole('button', { name: 'Hapus' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ya, Hapus Poli' }))
    expect((await screen.findByText(/histori pendaftaran/)).closest('[role="alert"]')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Tutup Semua lewat konfirmasi', async () => {
    api.patch.mockResolvedValue({ data: { data: { aktifonline: 0, jumlah: 2 } } })
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Tutup Semua' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ya, Tutup Semua' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/admin/poli/status-semua', { aktifonline: 0 }))
    expect(await screen.findByText('Semua poli ditutup')).toBeTruthy()
  })
})

describe('Manajemen Poli: dokter & jadwal (Keputusan 10)', () => {
  async function bukaTabDokter() {
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /Dokter & Jadwal/ }))
    await waitFor(() => expect(document.querySelector('[data-dokter="DOK-001"]')).toBeTruthy())
  }

  it('daftar dokter dengan jadwal & kuota; tambah dokter mengirim data yang benar', async () => {
    api.post.mockResolvedValue({ data: { data: { namadokter: 'dr. Citra', kodedokter: 'DOK-003', aktif: true } } })
    await bukaTabDokter()
    expect(document.querySelector('[data-dokter="DOK-001"]').textContent).toContain('Rabu 08:00–14:00 · 40 pasien')
    expect(document.querySelector('[data-dokter="DOK-002"]').textContent).toContain('Belum ada jadwal praktik')
    fireEvent.click(screen.getByRole('button', { name: '+ Tambah Dokter' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/Nama Dokter/), { target: { value: ' dr. Citra ' } })
    fireEvent.change(within(dialog).getByLabelText(/Poliklinik/), { target: { value: 'MATA' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Dokter' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/admin/dokter', { namadokter: 'dr. Citra', spesialisasi: null, kode_poli: 'MATA', aktif: true })
    )
    expect(await screen.findByText('Dokter ditambahkan')).toBeTruthy()
  })

  it('jadwal: jam selesai sebelum jam mulai ditolak di browser; tabrakan dari Backend tampil di isian jam', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Jadwal bertabrakan dengan jadwal 08:00–14:00 di hari yang sama', details: { field: 'jam_mulai' } } } })
    await bukaTabDokter()
    fireEvent.click(within(document.querySelector('[data-dokter="DOK-001"]')).getByRole('button', { name: '+ Jadwal' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText(/Hari/).value).toBe('3')
    fireEvent.change(within(dialog).getByLabelText(/Jam Selesai/), { target: { value: '07:00' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Jadwal' }))
    expect(within(dialog).getByText('Jam selesai harus setelah jam mulai')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByLabelText(/Jam Selesai/), { target: { value: '12:00' } })
    fireEvent.change(within(dialog).getByLabelText(/Kuota Pasien/), { target: { value: '2a5' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Jadwal' }))
    expect(await within(dialog).findAllByText(/bertabrakan/)).toHaveLength(2)
    expect(api.post).toHaveBeenCalledWith('/admin/dokter/DOK-001/jadwal', { hari: 3, jam_mulai: '08:00', jam_selesai: '12:00', kuota: 25 })
  })

  it('hapus jadwal lewat konfirmasi', async () => {
    api.delete.mockResolvedValue({ data: { data: {} } })
    await bukaTabDokter()
    fireEvent.click(screen.getByRole('button', { name: 'Hapus jadwal Rabu 08:00–14:00' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ya, Hapus Jadwal' }))
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/admin/dokter/jadwal/1'))
  })

  it('modal dan pesan tertutup setelah pindah halaman lalu kembali (<Activity>)', async () => {
    const { rerender } = buka(ManajemenPoliPage, 'visible')
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '+ Tambah Poliklinik' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    const isi = (
      <KerangkaDashboard role="admin">
        <ManajemenPoliPage />
      </KerangkaDashboard>
    )
    rerender(<Activity mode="hidden">{isi}</Activity>)
    rerender(<Activity mode="visible">{isi}</Activity>)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('Modal Admin: keyboard (temuan uji browser Chat 10)', () => {
  it('Escape menutup modal walaupun fokus lepas setelah simpan ditolak; isian pertama mendapat fokus', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Kode poli sudah ada' } } })
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '+ Tambah Poliklinik' }))
    const dialog = screen.getByRole('dialog')
    expect(document.activeElement).toBe(within(dialog).getByLabelText(/Kode Poli/))
    fireEvent.change(within(dialog).getByLabelText(/Kode Poli/), { target: { value: 'UMUM' } })
    fireEvent.change(within(dialog).getByLabelText(/Nama Poliklinik/), { target: { value: 'Poli Umum 2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Poliklinik' }))
    await within(dialog).findByText('Kode poli sudah ada')
    document.body.focus()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Escape pada dialog konfirmasi = Batal', async () => {
    buka(ManajemenPoliPage)
    await waitFor(() => expect(baris('UMUM')).toBeTruthy())
    fireEvent.click(within(baris('UMUM')).getByRole('button', { name: 'Hapus' }))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.delete).not.toHaveBeenCalled()
  })
})
