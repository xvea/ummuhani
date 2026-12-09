import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Activity } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'
import ManajemenAntrianPage from '@/app/dashboard/petugas/antrian/page'
import { tanggalJakarta } from '@/lib/manajemen-antrian'

// Manajemen Antrian Chat 9 (Keputusan 26, F18, F41): data per tanggal dari database, siaran hanya untuk hari ini,
// Panggil selalu antrean bersama dan terkunci untuk klik ganda, keadaan gagal muat yang jujur, ekspor Excel/CSV.

let pathname = '/dashboard/petugas/antrian'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn() },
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

// Unduhan ditangkap dari browser tiruan: isi Blob dan nama file pada tautan yang diklik.
const ekspor = { panggilan: [] }
function tangkapUnduhan() {
  let blobTerakhir = null
  URL.createObjectURL = vi.fn((blob) => {
    blobTerakhir = blob
    return 'blob:uji'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    ekspor.panggilan.push({ nama: this.download, blob: blobTerakhir })
  })
}
async function isiTeks(blob) {
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(new Uint8Array(await blob.arrayBuffer()))
}

const petugas = { login: 'siti.loket1', namalengkap: 'Siti Aminah', grupuser: 'petugas', loket: 1 }
const HARI_INI = tanggalJakarta()

let nomor = 0
const tiket = (tiketreg, status, extra = {}) => ({
  noindex: ++nomor,
  tiketreg,
  tanggalberobat: `${HARI_INI}T00:00:00.000Z`,
  poli: tiketreg.startsWith('B') ? 'ANAK' : 'UMUM',
  poliRef: { poli: tiketreg.startsWith('B') ? 'Poli Anak' : 'Poli Umum', lokasi: 'Lantai 1' },
  jenisantrian: 'BPJS',
  status_pendaftaran: status,
  jamdatang: '08:00:00',
  jumlah_lewati: 0,
  task: { task1: `${HARI_INI}T01:00:00.000Z`, task2: null, task3: null },
  ...extra,
})

const POLI = [
  { kode_poli: 'UMUM', poli: 'Poli Umum' },
  { kode_poli: 'ANAK', poli: 'Poli Anak' },
]

let dataPerTanggal = {}
let gagalAntrian = null
function siapkanApi() {
  api.get.mockImplementation((url, config) => {
    if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
    if (url === '/poli') return Promise.resolve({ data: { success: true, data: POLI } })
    if (url === '/antrian') {
      if (gagalAntrian) return Promise.reject(gagalAntrian)
      const tanggal = config?.params?.tanggal
      return Promise.resolve({ data: { success: true, data: dataPerTanggal[tanggal] || [] } })
    }
    return Promise.resolve({ data: { success: true, data: [] } })
  })
}

function buka(mode) {
  const isi = (
    <KerangkaDashboard role="petugas">
      <ManajemenAntrianPage />
    </KerangkaDashboard>
  )
  return render(mode ? <Activity mode={mode}>{isi}</Activity> : isi)
}

const panggilanAntrian = () => api.get.mock.calls.filter(([url]) => url === '/antrian')

beforeEach(() => {
  pathname = '/dashboard/petugas/antrian'
  nomor = 0
  gagalAntrian = null
  dataPerTanggal = { [HARI_INI]: [tiket('A-001', 'waiting'), tiket('B-001', 'called', { loket: 2 })] }
  ekspor.panggilan = []
  tangkapUnduhan()
  api.get.mockReset()
  api.post.mockReset()
  socket.on.mockClear()
  for (const key of Object.keys(socket.handlers)) delete socket.handlers[key]
  socket.connected = false
  siapkanApi()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Manajemen Antrian: data per tanggal dan siaran', () => {
  it('memuat antrian tanggal hari ini lewat parameter tanggal', async () => {
    buka()
    await screen.findByText('A-001')
    expect(panggilanAntrian().some(([, config]) => config?.params?.tanggal === HARI_INI)).toBe(true)
  })

  it('tiket baru dari siaran masuk saat melihat hari ini', async () => {
    buka()
    await screen.findByText('A-001')
    act(() => socket.kirim('queue:update', { actionType: 'create', queue: tiket('A-002', 'waiting') }))
    expect(await screen.findByText('A-002')).toBeTruthy()
  })

  it('siaran hari ini tidak masuk ke daftar tanggal lain', async () => {
    dataPerTanggal['2026-01-05'] = [tiket('C-009', 'done', { tanggalberobat: '2026-01-05T00:00:00.000Z' })]
    const { container } = buka()
    await screen.findByText('A-001')
    fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: '2026-01-05' } })
    await screen.findByText('C-009')
    act(() => socket.kirim('queue:update', { actionType: 'create', queue: tiket('A-003', 'waiting') }))
    expect(screen.queryByText('A-003')).toBeNull()
    expect(screen.getByText('TOTAL TANGGAL INI')).toBeTruthy()
    // Isian tanggal dikosongkan → kembali ke hari ini.
    fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: '' } })
    expect(container.querySelector('input[type="date"]').value).toBe(HARI_INI)
    expect(await screen.findByText('A-001')).toBeTruthy()
  })

  it('jawaban tanggal lama yang terlambat diabaikan setelah tanggal diganti', async () => {
    let lepasLama
    const { container } = buka()
    await screen.findByText('A-001')
    dataPerTanggal['2026-01-05'] = [tiket('C-009', 'done')]
    dataPerTanggal['2026-01-04'] = [tiket('D-004', 'done')]
    api.get.mockImplementation((url, config) => {
      if (url === '/antrian' && config?.params?.tanggal === '2026-01-04') {
        return new Promise((resolve) => {
          lepasLama = () => resolve({ data: { data: dataPerTanggal['2026-01-04'] } })
        })
      }
      if (url === '/antrian') return Promise.resolve({ data: { data: dataPerTanggal[config?.params?.tanggal] || [] } })
      if (url === '/poli') return Promise.resolve({ data: { data: POLI } })
      return Promise.resolve({ data: { data: petugas } })
    })
    const isian = container.querySelector('input[type="date"]')
    fireEvent.change(isian, { target: { value: '2026-01-04' } })
    fireEvent.change(isian, { target: { value: '2026-01-05' } })
    await screen.findByText('C-009')
    await act(async () => lepasLama())
    expect(screen.queryByText('D-004')).toBeNull()
    expect(screen.getByText('C-009')).toBeTruthy()
  })

  it('setelah koneksi putus lalu tersambung lagi, daftar dimuat ulang (F18)', async () => {
    buka()
    await screen.findByText('A-001')
    const sebelum = panggilanAntrian().length
    dataPerTanggal[HARI_INI] = [...dataPerTanggal[HARI_INI], tiket('A-004', 'waiting')]
    act(() => socket.kirim('connect'))
    expect(await screen.findByText('A-004')).toBeTruthy()
    expect(panggilanAntrian().length).toBeGreaterThan(sebelum)
  })

  it('pasien yang belum didaftarkan ditulis jujur dan loket pemanggil tampil', async () => {
    buka()
    const baris = (await screen.findByText('A-001')).closest('tr')
    expect(baris.textContent).toContain('Belum didaftarkan')
    expect(baris.textContent).not.toContain('Pasien Pendaftaran')
    expect(baris.textContent).not.toContain('Dokter Poli')
    expect(screen.getByText('B-001').closest('tr').textContent).toContain('Loket 02')
  })

  it('cari nomor antrian tanpa tanda hubung tetap ketemu', async () => {
    const { container } = buka()
    await screen.findByText('A-001')
    fireEvent.change(container.querySelector('input[type="search"]'), { target: { value: 'b001' } })
    await waitFor(() => expect(screen.queryByText('A-001')).toBeNull())
    expect(screen.getByText('B-001')).toBeTruthy()
  })
})

describe('Manajemen Antrian: gagal muat', () => {
  it('server tidak dapat dihubungi → kotak merah + Coba Lagi, bukan daftar kosong', async () => {
    gagalAntrian = new Error('Network Error')
    buka()
    const kotak = await screen.findByTestId('gagal-muat-antrian')
    expect(kotak.textContent).toContain('tidak dapat dimuat')
    expect(screen.queryByText(/Tidak ada data antrian/)).toBeNull()
    expect(screen.getByText('TOTAL HARI INI').parentElement.textContent).toContain('–')
    gagalAntrian = null
    fireEvent.click(within(kotak).getByRole('button', { name: 'Coba Lagi' }))
    expect(await screen.findByText('A-001')).toBeTruthy()
    expect(screen.queryByTestId('gagal-muat-antrian')).toBeNull()
  })
})

describe('Manajemen Antrian: + Panggil Antrian', () => {
  it('selalu antrean bersama walaupun filter poli dipilih (Keputusan 26)', async () => {
    api.post.mockResolvedValue({ data: { data: tiket('A-001', 'called', { loket: 1 }) } })
    const { container } = buka()
    await screen.findByText('A-001')
    fireEvent.change(container.querySelectorAll('select')[0], { target: { value: 'ANAK' } })
    fireEvent.click(screen.getByRole('button', { name: /Panggil Antrian/ }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/antrian/panggil', {}))
  })

  it('klik ganda hanya mengirim satu panggilan (F41) dan pesan berhasil muncul', async () => {
    let selesai
    api.post.mockImplementation(
      () =>
        new Promise((resolve) => {
          selesai = () => resolve({ data: { data: tiket('A-001', 'called', { loket: 1 }) } })
        })
    )
    buka()
    await screen.findByText('A-001')
    const tombol = screen.getByRole('button', { name: /Panggil Antrian/ })
    act(() => {
      fireEvent.click(tombol)
      fireEvent.click(tombol)
    })
    expect(api.post).toHaveBeenCalledTimes(1)
    await act(async () => selesai())
    const pesan = await screen.findByText('Berhasil dipanggil')
    expect(pesan.parentElement.textContent).toContain('Loket 01')
  })

  it('pesan Backend ditampilkan bila tidak ada antrian menunggu', async () => {
    api.post.mockRejectedValue({ response: { status: 404, data: { message: 'Tidak ada antrian menunggu' } } })
    buka()
    await screen.findByText('A-001')
    fireEvent.click(screen.getByRole('button', { name: /Panggil Antrian/ }))
    expect((await screen.findByText('Tidak ada antrian menunggu')).closest('[role="alert"]')).toBeTruthy()
  })

  it('pesan tidak muncul lagi setelah pindah halaman lalu kembali (<Activity>)', async () => {
    api.post.mockResolvedValue({ data: { data: tiket('A-001', 'called', { loket: 1 }) } })
    const { rerender } = buka('visible')
    await screen.findByText('A-001')
    fireEvent.click(screen.getByRole('button', { name: /Panggil Antrian/ }))
    await screen.findByText('Berhasil dipanggil')
    const isi = (
      <KerangkaDashboard role="petugas">
        <ManajemenAntrianPage />
      </KerangkaDashboard>
    )
    rerender(<Activity mode="hidden">{isi}</Activity>)
    rerender(<Activity mode="visible">{isi}</Activity>)
    await waitFor(() => expect(screen.queryByText('Berhasil dipanggil')).toBeNull())
  })
})

describe('Manajemen Antrian: ekspor', () => {
  it('Export membuka pilihan Excel dan CSV; CSV berisi status Indonesia, dokter, dan semua baris tersaring', async () => {
    dataPerTanggal[HARI_INI] = Array.from({ length: 12 }, (_, i) =>
      tiket(`A-${String(i + 1).padStart(3, '0')}`, i === 0 ? 'done' : 'waiting', i === 0 ? {
        norm: '000001',
        pasien: { nama: 'Budi, "Santoso"' },
        dokterRef: { namadokter: 'dr. Andi' },
        loket: 1,
      } : {})
    )
    buka()
    await screen.findByText('A-001')
    fireEvent.click(screen.getByRole('button', { name: 'Export Excel/CSV' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /CSV/ }))
    const berkas = ekspor.panggilan[0]
    expect(berkas.nama).toBe(`antrian-${HARI_INI}.csv`)
    const isi = await isiTeks(berkas.blob)
    expect(isi.startsWith('\uFEFF')).toBe(true)
    const baris = isi.trim().split('\r\n')
    expect(baris).toHaveLength(13)
    expect(baris[1]).toContain('"Selesai"')
    expect(baris[1]).toContain('"dr. Andi"')
    expect(baris[1]).toContain('"Budi, ""Santoso"""')
    expect(baris[2]).toContain('"Menunggu"')
    expect(isi).not.toMatch(/"waiting"|"done"/)
  })

  it('pilihan Excel mengunduh .xlsx', async () => {
    buka()
    await screen.findByText('A-001')
    fireEvent.click(screen.getByRole('button', { name: 'Export Excel/CSV' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Excel/ }))
    const berkas = ekspor.panggilan[0]
    expect(berkas.nama).toBe(`antrian-${HARI_INI}.xlsx`)
    expect(berkas.blob.type).toContain('spreadsheetml')
    expect(new Uint8Array(await berkas.blob.arrayBuffer())[0]).toBe(0x50) // "PK"
  })

  it('tombol Export dikunci bila data gagal dimuat', async () => {
    gagalAntrian = new Error('Network Error')
    buka()
    await screen.findByTestId('gagal-muat-antrian')
    expect(screen.getByRole('button', { name: 'Export Excel/CSV' }).disabled).toBe(true)
  })
})
