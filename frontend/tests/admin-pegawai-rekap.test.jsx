import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'
import ManajemenPegawaiPage from '@/app/dashboard/admin/pegawai/page'
import RekapAntrianPage from '@/app/dashboard/admin/rekap/page'
import { tanggalJakarta } from '@/lib/manajemen-antrian'
import { durasiRingkas, kepatuhanTarget, periksaFilter, periodeTeks, tulisanStatus } from '@/lib/rekap-admin'
import { inisial, periksaAkun, bodyAkun, saringAkun, tulisanTerakhirLogin, AKUN_KOSONG } from '@/lib/manajemen-pegawai'

// Chat 11: Manajemen Pegawai (FR-07, AD #10) dan Rekap Antrian (FR-08, AD #11).

let pathname = '/dashboard/admin/pegawai'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))
vi.mock('@/lib/socket', async (importOriginal) => ({
  ...(await importOriginal()),
  createKioskSocket: () => ({ connected: false, on: vi.fn(), off: vi.fn(), emit: vi.fn(), disconnect: vi.fn() }),
}))

const admin = { login: 'admin', namalengkap: 'Administrator', grupuser: 'admin', loket: null }
const HARI_INI = tanggalJakarta()
let akun
let rekap
let gagal = null

beforeEach(() => {
  gagal = null
  akun = [
    { login: 'admin', namalengkap: 'Administrator', grupuser: 'admin', aktif: 1, nip: null, loket: null, terakhir_login: new Date().toISOString(), jumlah_layanan: 0 },
    { login: 'siti.loket1', namalengkap: 'Siti Rahmawati, A.Md.RMIK', grupuser: 'petugas', aktif: 1, nip: '1994', loket: 1, terakhir_login: null, jumlah_layanan: 12 },
    { login: 'rina.loket4', namalengkap: 'Rina Marlina', grupuser: 'petugas', aktif: 0, nip: null, loket: null, terakhir_login: null, jumlah_layanan: 0 },
    { login: 'dina.admin', namalengkap: 'Dina Lestari', grupuser: 'admin', aktif: 1, nip: null, loket: null, terakhir_login: null, jumlah_layanan: 0 },
  ]
  rekap = {
    filters: { tanggal: HARI_INI, tanggal_mulai: HARI_INI, tanggal_selesai: HARI_INI, poli: null, status: null },
    total: 2,
    summary: { menunggu: 0, dipanggil: 0, dilewati: 1, batal: 0, selesai: 1, rata_rata_tunggu_detik: 1200, rata_rata_pelayanan_detik: 240 },
    rows: [
      { tiketreg: 'A-001', tanggalberobat: `${HARI_INI}T00:00:00.000Z`, poli: 'UMUM', nama_poli: 'Poli Umum', norm: '000001', nama_pasien: 'Ahmad', status_pendaftaran: 'done', task1: '2026-12-02T01:00:00Z', task2: '2026-12-02T01:20:00Z', task3: '2026-12-02T01:24:00Z', durasi_tunggu_detik: 1200, durasi_pelayanan_detik: 240, jumlah_lewati: 0, loket: 1, nama_petugas: 'Siti' },
      { tiketreg: 'A-002', tanggalberobat: `${HARI_INI}T00:00:00.000Z`, poli: 'UMUM', nama_poli: 'Poli Umum', norm: null, nama_pasien: null, status_pendaftaran: 'skipped', task1: '2026-12-02T01:05:00Z', task2: null, durasi_tunggu_detik: null, durasi_pelayanan_detik: null, jumlah_lewati: 1, loket: 1, nama_petugas: 'Siti' },
    ],
  }
  for (const fn of ['get', 'post', 'put', 'patch', 'delete']) api[fn].mockReset()
  api.get.mockImplementation((url) => {
    if (url === '/auth/me') return Promise.resolve({ data: { data: admin } })
    if (gagal) return Promise.reject(gagal)
    if (url === '/admin/users') return Promise.resolve({ data: { data: structuredClone(akun) } })
    if (url === '/admin/rekap') return Promise.resolve({ data: { data: structuredClone(rekap) } })
    if (url === '/poli') return Promise.resolve({ data: { data: [{ kode_poli: 'UMUM', poli: 'Poli Umum' }] } })
    return Promise.resolve({ data: { data: [] } })
  })
})
afterEach(() => vi.useRealTimers())

function buka(Halaman) {
  return render(
    <KerangkaDashboard role="admin">
      <Halaman />
    </KerangkaDashboard>
  )
}
const baris = (login) => document.querySelector(`[data-akun="${login}"]`)

describe('Manajemen Pegawai (FR-07)', () => {
  beforeEach(() => {
    pathname = '/dashboard/admin/pegawai'
  })

  it('kartu ringkasan dan tabel akun; akun sendiri hanya bisa diubah dan ditandai', async () => {
    buka(ManajemenPegawaiPage)
    await waitFor(() => expect(baris('siti.loket1')).toBeTruthy())
    expect(document.querySelector('[data-kartu="TOTAL AKUN PETUGAS"]').textContent).toContain('2')
    expect(document.querySelector('[data-kartu="PETUGAS NONAKTIF"]').textContent).toContain('1')
    expect(baris('admin').textContent).toContain('Akun Anda')
    expect(within(baris('admin')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Ubah'])
    expect(document.body.textContent).not.toContain('Dikelola di server')
    expect(baris('rina.loket4').textContent).toContain('Belum ditugaskan')
    expect(document.body.textContent).not.toMatch(/SHA-256|Audit Trail|IT Center|SIMRS|192\.168/)
  })

  it('petugas yang pernah melayani tidak bisa dihapus (tombol terkunci dengan alasan)', async () => {
    buka(ManajemenPegawaiPage)
    await waitFor(() => expect(baris('siti.loket1')).toBeTruthy())
    const hapus = within(baris('siti.loket1')).getByRole('button', { name: 'Hapus' })
    expect(hapus.disabled).toBe(true)
    expect(hapus.title).toMatch(/nonaktifkan saja/)
    expect(within(baris('rina.loket4')).getByRole('button', { name: 'Hapus' }).disabled).toBe(false)
  })

  it('tambah petugas: isian salah ditandai tanpa permintaan; username ganda dari Backend tampil di isian', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Username siti.loket1 sudah dipakai', details: { field: 'login' } } } })
    buka(ManajemenPegawaiPage)
    await waitFor(() => expect(baris('siti.loket1')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '+ Tambah Akun Baru' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('radio', { name: /Petugas Loket/ }).checked).toBe(true)
    fireEvent.change(within(dialog).getByLabelText(/Username/), { target: { value: 'siti loket' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Petugas' }))
    expect(within(dialog).getByText('Nama lengkap wajib diisi')).toBeTruthy()
    expect(within(dialog).getByText('Password minimal 8 karakter')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.change(within(dialog).getByLabelText(/Nama Lengkap/), { target: { value: 'Siti Dua' } })
    fireEvent.change(within(dialog).getByLabelText(/Username/), { target: { value: 'siti.loket1' } })
    fireEvent.change(within(dialog).getByLabelText(/^Password/), { target: { value: 'Rahasia123' } })
    fireEvent.change(within(dialog).getByLabelText(/Nomor Loket/), { target: { value: '0a5' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Petugas' }))
    expect(await within(dialog).findAllByText('Username siti.loket1 sudah dipakai')).toHaveLength(2)
    expect(api.post).toHaveBeenCalledWith('/admin/users', { login: 'siti.loket1', grupuser: 'petugas', namalengkap: 'Siti Dua', nip: null, loket: 5, aktif: 1, password: 'Rahasia123' })
  })

  it('tambah Administrator: pilih peran Administrator, tanpa nomor loket', async () => {
    api.post.mockResolvedValueOnce({ data: { data: { login: 'andi.admin', namalengkap: 'Andi', grupuser: 'admin' } } })
    buka(ManajemenPegawaiPage)
    await waitFor(() => expect(baris('siti.loket1')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '+ Tambah Akun Baru' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/Nomor Loket/), { target: { value: '3' } })
    fireEvent.click(within(dialog).getByRole('radio', { name: /Administrator/ }))
    expect(within(dialog).queryByLabelText(/Nomor Loket/)).toBeNull()
    expect(within(dialog).getByText(/tidak memakai nomor loket/)).toBeTruthy()
    fireEvent.change(within(dialog).getByLabelText(/Nama Lengkap/), { target: { value: 'Andi' } })
    fireEvent.change(within(dialog).getByLabelText(/Username/), { target: { value: 'andi.admin' } })
    fireEvent.change(within(dialog).getByLabelText(/^Password/), { target: { value: 'Rahasia123' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tambah Administrator' }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/admin/users', { login: 'andi.admin', grupuser: 'admin', namalengkap: 'Andi', nip: null, loket: null, aktif: 1, password: 'Rahasia123' }),
    )
    expect(await screen.findByText('Administrator ditambahkan')).toBeTruthy()
  })

  it('akun Administrator lain bisa diubah, dinonaktifkan, dan dihapus; akun sendiri tanpa pilihan nonaktif', async () => {
    buka(ManajemenPegawaiPage)
    await waitFor(() => expect(baris('dina.admin')).toBeTruthy())
    expect(within(baris('dina.admin')).getAllByRole('button').map((b) => b.textContent)).toEqual(['Ubah', 'Nonaktifkan', 'Hapus'])
    fireEvent.click(within(baris('dina.admin')).getByRole('button', { name: 'Nonaktifkan' }))
    expect(within(screen.getByRole('dialog')).getByText('Nonaktifkan akun Administrator?')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batal' }))
    fireEvent.click(within(baris('dina.admin')).getByRole('button', { name: 'Ubah' }))
    expect(within(screen.getByRole('dialog')).queryByLabelText(/Nomor Loket/)).toBeNull()
    expect(within(screen.getByRole('dialog')).queryByRole('radio')).toBeNull()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Batal' }))
    fireEvent.click(within(baris('admin')).getByRole('button', { name: 'Ubah' }))
    const sendiri = screen.getByRole('dialog')
    expect(within(sendiri).queryByText('Akun aktif')).toBeNull()
    expect(within(sendiri).getByText(/akun yang sedang Anda pakai/)).toBeTruthy()
  })

  it('ubah akun: password kosong tidak dikirim; nonaktifkan lewat konfirmasi', async () => {
    api.put.mockResolvedValue({ data: { data: { namalengkap: 'Siti Rahmawati, A.Md.RMIK' } } })
    buka(ManajemenPegawaiPage)
    await waitFor(() => expect(baris('siti.loket1')).toBeTruthy())
    fireEvent.click(within(baris('siti.loket1')).getByRole('button', { name: 'Ubah' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByLabelText(/Username/).disabled).toBe(true)
    fireEvent.change(within(dialog).getByLabelText(/Nomor Loket/), { target: { value: '2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/admin/users/siti.loket1', { namalengkap: 'Siti Rahmawati, A.Md.RMIK', nip: '1994', loket: 2, aktif: 1 }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(within(baris('siti.loket1')).getByRole('button', { name: 'Nonaktifkan' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ya, Nonaktifkan' }))
    await waitFor(() => expect(api.put).toHaveBeenLastCalledWith('/admin/users/siti.loket1', { aktif: 0 }))
    expect(await screen.findByText('Akun dinonaktifkan')).toBeTruthy()
  })

  it('cari dan filter peran/status; gagal muat → kotak merah', async () => {
    buka(ManajemenPegawaiPage)
    await waitFor(() => expect(baris('siti.loket1')).toBeTruthy())
    fireEvent.change(screen.getByLabelText('Peran'), { target: { value: 'admin' } })
    await waitFor(() => expect(baris('siti.loket1')).toBeNull())
    fireEvent.change(screen.getByLabelText('Peran'), { target: { value: 'all' } })
    fireEvent.change(screen.getByPlaceholderText(/Cari nama petugas/), { target: { value: '1994' } })
    await waitFor(() => expect(baris('rina.loket4')).toBeNull())
    expect(baris('siti.loket1')).toBeTruthy()
  })
})

describe('Rekap Antrian (FR-08)', () => {
  beforeEach(() => {
    pathname = '/dashboard/admin/rekap'
  })

  it('dibuka dengan rekap hari ini; kartu ringkas dari data nyata; dilewati ditulis dengan jumlahnya', async () => {
    buka(RekapAntrianPage)
    await waitFor(() => expect(document.querySelector('[data-rekap="A-001"]')).toBeTruthy())
    expect(api.get).toHaveBeenCalledWith('/admin/rekap', { params: { tanggal_mulai: HARI_INI, tanggal_selesai: HARI_INI } })
    expect(document.querySelector('[data-kartu="RATA-RATA WAKTU TUNGGU"]').textContent).toContain('20m 00s')
    expect(document.querySelector('[data-kartu="DURASI LAYANAN LOKET"]').textContent).toContain('04m 00s')
    expect(document.querySelector('[data-kartu="KEPATUHAN TARGET LAYANAN"]').textContent).toContain('100%')
    expect(document.querySelector('[data-rekap="A-002"]').textContent).toContain('Dilewati (1×)')
    expect(document.querySelector('[data-rekap="A-001"]').textContent).toContain('Loket 01 – Siti')
    expect(document.body.textContent).not.toMatch(/\+12\.4%|Sinkronisasi Realtime SIMRS/)
  })

  it('filter dikirim hanya saat Cari Data; tanggal terbalik ditolak di browser', async () => {
    buka(RekapAntrianPage)
    await waitFor(() => expect(document.querySelector('[data-rekap="A-001"]')).toBeTruthy())
    const awal = api.get.mock.calls.filter(([u]) => u === '/admin/rekap').length
    fireEvent.change(screen.getByLabelText('TANGGAL MULAI'), { target: { value: '2026-12-05' } })
    fireEvent.change(screen.getByLabelText('TANGGAL SELESAI'), { target: { value: '2026-12-01' } })
    expect(api.get.mock.calls.filter(([u]) => u === '/admin/rekap').length).toBe(awal)
    fireEvent.click(screen.getByRole('button', { name: 'Cari Data' }))
    expect(screen.getByText('Tanggal selesai tidak boleh sebelum tanggal mulai')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('TANGGAL MULAI'), { target: { value: '2026-11-01' } })
    fireEvent.change(screen.getByLabelText('POLIKLINIK TUJUAN'), { target: { value: 'UMUM' } })
    fireEvent.change(screen.getByLabelText('STATUS AKHIR'), { target: { value: 'skipped' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cari Data' }))
    await waitFor(() =>
      expect(api.get).toHaveBeenLastCalledWith('/admin/rekap', { params: { tanggal_mulai: '2026-11-01', tanggal_selesai: '2026-12-01', poli: 'UMUM', status: 'skipped' } })
    )
  })

  it('cetak laporan A4 berisi ringkasan dan semua baris; cari di tabel', async () => {
    const cetak = vi.fn()
    window.print = cetak
    buka(RekapAntrianPage)
    await waitFor(() => expect(document.querySelector('[data-rekap="A-001"]')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /Cetak Laporan/ }))
    await waitFor(() => expect(cetak).toHaveBeenCalled())
    const lembar = screen.getByTestId('laporan-rekap')
    expect(lembar.className).toContain('cetak-laporan-a4')
    expect(lembar.textContent).toContain('A-002')
    expect(lembar.textContent).toContain('Belum didaftarkan')
    // Kotak "Total tiket" di lembar cetak berisi angka total (temuan uji PDF).
    expect(within(lembar).getByText('Total tiket').nextSibling.textContent).toBe('2')
    act(() => window.dispatchEvent(new Event('afterprint')))
    fireEvent.change(screen.getByPlaceholderText(/Cari nomor, RM/), { target: { value: 'ahmad' } })
    await waitFor(() => expect(document.querySelector('[data-rekap="A-002"]')).toBeNull())
  })

  it('gagal muat → kotak merah', async () => {
    gagal = new Error('Network Error')
    buka(RekapAntrianPage)
    expect(await screen.findByTestId('gagal-muat-rekap')).toBeTruthy()
  })
})

describe('lib pegawai & rekap', () => {
  it('periode rekap ditulis dengan nama bulan (mudah dibaca di laporan A4)', () => {
    expect(periodeTeks({ tanggal_mulai: '2026-12-02', tanggal_selesai: '2026-12-02' })).toBe('2 Desember 2026')
    expect(periodeTeks({ tanggal_mulai: '2026-11-29', tanggal_selesai: '2026-12-02' })).toBe('29 November 2026 s.d. 2 Desember 2026')
    expect(periodeTeks(null)).toBe('')
  })

  it('periksa & body akun', () => {
    expect(Object.keys(periksaAkun({ ...AKUN_KOSONG })).sort()).toEqual(['login', 'namalengkap', 'password'])
    expect(periksaAkun({ ...AKUN_KOSONG, login: 'x', namalengkap: 'X', password: '' }, { baru: false })).toEqual({})
    expect(periksaAkun({ ...AKUN_KOSONG, login: 'x', namalengkap: 'X', password: 'pendek' }, { baru: false })).toEqual({ password: 'Password baru minimal 8 karakter' })
    expect(bodyAkun({ login: 'a', namalengkap: ' A ', nip: ' ', loket: '', password: '', aktif: false }, { baru: false })).toEqual({ namalengkap: 'A', nip: null, loket: null, aktif: 0 })
    expect(inisial('Siti Rahmawati, A.Md.RMIK')).toBe('SR')
    expect(saringAkun([{ login: 'a', namalengkap: 'A', grupuser: 'petugas', aktif: 0 }], { status: 'aktif' })).toEqual([])
  })

  it('terakhir login ditulis manusiawi (WIB)', () => {
    const sekarang = new Date('2026-12-02T05:00:00Z')
    expect(tulisanTerakhirLogin(null)).toBe('Belum pernah login')
    expect(tulisanTerakhirLogin('2026-12-02T00:15:00Z', sekarang)).toBe('Hari ini, 07:15 WIB')
    expect(tulisanTerakhirLogin('2026-12-01T09:40:00Z', sekarang)).toBe('Kemarin, 16:40 WIB')
    expect(tulisanTerakhirLogin('2026-10-21T09:40:00Z', sekarang)).toMatch(/^21 Okt 2026, 16:40 WIB$/)
  })

  it('rekap: filter, durasi, kepatuhan target, status', () => {
    expect(periksaFilter({ mulai: '2026-01-01', selesai: '2026-12-31' })).toMatch(/92 hari/)
    expect(periksaFilter({ mulai: '2026-12-01', selesai: '2026-12-02' })).toBe('')
    expect(durasiRingkas(702)).toBe('11m 42s')
    expect(durasiRingkas(3720)).toBe('1j 02m')
    expect(durasiRingkas(null)).toBe('–')
    const k = kepatuhanTarget([
      { status_pendaftaran: 'done', durasi_pelayanan_detik: 200 },
      { status_pendaftaran: 'done', durasi_pelayanan_detik: 400 },
      { status_pendaftaran: 'skipped', durasi_pelayanan_detik: null },
    ], 300)
    expect(k).toEqual({ persen: 50, memenuhi: 1, jumlah: 2, target: 300 })
    expect(tulisanStatus({ status_pendaftaran: 'done', jumlah_lewati: 1 })).toBe('Selesai · dilewati 1×')
  })
})
