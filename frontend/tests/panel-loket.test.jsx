import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Activity } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard, { INTERVAL_CEK_SESI } from '@/components/dashboard/KerangkaDashboard'
import PanelLoketPage from '@/app/dashboard/petugas/page'
import ManajemenAntrianPage from '@/app/dashboard/petugas/antrian/page'

// Panel Loket Chat 7: antrean bersama semua poli (Keputusan 3), nomor dilewati kembali / Batal / panggil langsung
// (Keputusan 21), pesan berhasil sesuai SRS, Socket.io bergabung ulang (F18), dan pengecekan sesi berkala (B27).

let pathname = '/dashboard/petugas'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn() },
}))

// Socket palsu yang menyimpan handler; gabungRuang memakai fungsi asli.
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

const petugas = { login: 'siti.loket1', namalengkap: 'Siti Aminah', grupuser: 'petugas', poli: 'UMUM', loket: 1 }

const tiket = (tiketreg, status, extra = {}) => ({
  tiketreg,
  poli: tiketreg.startsWith('B') ? 'ANAK' : 'UMUM',
  poliRef: { poli: tiketreg.startsWith('B') ? 'Poli Anak' : 'Poli Umum' },
  jenisantrian: 'BPJS',
  status_pendaftaran: status,
  jamdatang: '08:00:00',
  jumlah_lewati: 0,
  ...extra,
})

let daftar = []
function dataLoket(rows) {
  daftar = rows
  api.get.mockImplementation((url) =>
    Promise.resolve({ data: { success: true, data: url === '/auth/me' ? petugas : daftar } })
  )
}

function bukaPanel() {
  return render(
    <KerangkaDashboard role="petugas">
      <PanelLoketPage />
    </KerangkaDashboard>
  )
}

const kartuDilayani = () => screen.getByText('NOMOR ANTRIAN DIPANGGIL').parentElement
const panggilanAntrian = () => api.get.mock.calls.filter(([url]) => url === '/antrian').length

beforeEach(() => {
  pathname = '/dashboard/petugas'
  api.get.mockReset()
  api.post.mockReset()
  for (const key of Object.keys(socket.handlers)) delete socket.handlers[key]
  socket.emit.mockClear()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Panel Loket: antrean bersama semua poli', () => {
  it('"Sedang Dilayani" hanya nomor milik loket sendiri; nomor loket lain tampil dengan nomor loketnya', async () => {
    dataLoket([tiket('A-001', 'called', { loket: 2, petugas: 'dewi.loket2' }), tiket('A-002', 'waiting')])
    const { container } = bukaPanel()
    await screen.findByText(/Selamat bertugas, Siti Aminah/)
    await waitFor(() => expect(container.querySelector('[data-tiket="A-001"]')).toBeTruthy())
    expect(within(kartuDilayani()).getByText('---')).toBeTruthy()
    expect(screen.getByText('LOKET SIAGA')).toBeTruthy()
    expect(container.querySelector('[data-tiket="A-001"]').textContent).toContain('Loket 02')
    // Loket ini masih bisa memanggil walaupun loket lain sedang melayani.
    expect(screen.getByRole('button', { name: /Panggil Berikutnya/ }).disabled).toBe(false)
  })

  it('nomor yang dipanggil loket ini tampil sebagai Sedang Dilayani', async () => {
    dataLoket([tiket('A-001', 'called', { loket: 2 }), tiket('B-001', 'called', { loket: 1, petugas: 'siti.loket1' })])
    bukaPanel()
    await waitFor(() => expect(within(kartuDilayani()).getByText('B-001')).toBeTruthy())
    expect(screen.getByText('SEDANG DILAYANI')).toBeTruthy()
    // Baris "Speaker Central" dihapus (2 Des 2026): tidak dipakai petugas dan mengganggu tampilan.
    expect(document.body.textContent).not.toMatch(/Speaker Central|Lobby Utama/)
  })

  it('Panggil Berikutnya tidak mengirim poli: Backend memilih tiket paling awal dari semua poli', async () => {
    dataLoket([tiket('B-001', 'waiting'), tiket('A-001', 'waiting')])
    api.post.mockResolvedValue({ data: { data: tiket('B-001', 'called', { loket: 1, petugas: 'siti.loket1', jumlah_panggil: 1 }) } })
    bukaPanel()
    const tombol = await screen.findByRole('button', { name: /Panggil Berikutnya/ })
    await waitFor(() => expect(tombol.disabled).toBe(false))
    fireEvent.click(tombol)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/antrian/panggil', {}))
  })

  it('klik ganda yang cepat hanya mengirim satu panggilan dan tidak memunculkan kotak merah', async () => {
    dataLoket([tiket('A-001', 'waiting'), tiket('A-002', 'waiting')])
    let selesai
    api.post.mockImplementation(
      () => new Promise((resolve) => {
        selesai = () => resolve({ data: { data: tiket('A-001', 'called', { loket: 1, petugas: 'siti.loket1', jumlah_panggil: 1 }) } })
      })
    )
    bukaPanel()
    const tombol = await screen.findByRole('button', { name: /Panggil Berikutnya/ })
    await waitFor(() => expect(tombol.disabled).toBe(false))
    // Dua klik di dalam satu act: tampilan belum sempat diperbarui di antara keduanya, seperti klik ganda di browser.
    act(() => {
      tombol.click()
      tombol.click()
    })
    expect(api.post).toHaveBeenCalledTimes(1)
    await act(async () => selesai())
    await waitFor(() => expect(document.querySelector('[data-pesan]')).toBeTruthy())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('daftar diurutkan menurut urutan tiket diambil, juga untuk tiket baru dari Socket.io', async () => {
    dataLoket([
      tiket('A-001', 'waiting', { noindex: 2 }),
      tiket('B-001', 'waiting', { noindex: 1 }),
      tiket('A-002', 'waiting', { noindex: 4 }),
    ])
    const { container } = bukaPanel()
    const urutan = () => [...container.querySelectorAll('[data-tiket]')].map((el) => el.dataset.tiket)
    await waitFor(() => expect(urutan()).toEqual(['B-001', 'A-001', 'A-002']))
    act(() => socket.kirim('queue:update', { actionType: 'create', queue: tiket('C-001', 'waiting', { noindex: 3 }) }))
    expect(urutan()).toEqual(['B-001', 'A-001', 'C-001', 'A-002'])
  })

  it('daftar hanya 12 kartu yang paling perlu tindakan; nomor lain tetap bisa dicari', async () => {
    const rows = [
      ...Array.from({ length: 6 }, (_, i) => tiket(`A-${String(i + 1).padStart(3, '0')}`, 'done', { noindex: i + 1 })),
      tiket('A-007', 'called', { noindex: 7, loket: 2 }),
      tiket('A-008', 'called', { noindex: 8, loket: 1, petugas: 'siti.loket1' }),
      ...Array.from({ length: 12 }, (_, i) => tiket(`A-${String(i + 9).padStart(3, '0')}`, 'waiting', { noindex: i + 9 })),
    ]
    dataLoket(rows)
    const { container } = bukaPanel()
    const kartu = () => [...container.querySelectorAll('[data-tiket]')].map((el) => el.dataset.tiket)
    await waitFor(() => expect(kartu()).toHaveLength(12))
    expect(kartu().slice(0, 3)).toEqual(['A-008', 'A-007', 'A-009'])
    expect(kartu().some((t) => Number(t.slice(2)) <= 6)).toBe(false)
    expect(container.textContent).toMatch(/Menampilkan\s*12\s*dari\s*20\s*antrian hari ini/)
    expect(screen.getByRole('link', { name: /Lihat Seluruh 20 Pasien/ })).toBeTruthy()

    fireEvent.change(screen.getByPlaceholderText('Cari No. Antrian...'), { target: { value: 'A-003' } })
    await waitFor(() => expect(kartu()).toEqual(['A-003']))
    expect(container.textContent).toMatch(/Menampilkan\s*1\s*dari\s*1\s*antrian yang cocok/)
  })

  it('Panggil Berikutnya paling menonjol: satu baris penuh dan menampilkan jumlah menunggu', async () => {
    dataLoket([tiket('A-001', 'waiting'), tiket('A-002', 'waiting')])
    bukaPanel()
    const tombol = await screen.findByRole('button', { name: /Panggil Berikutnya/ })
    await waitFor(() => expect(tombol.textContent).toContain('2 menunggu'))
    expect(tombol.className).toContain('col-span-2')
    expect(tombol.className).toContain('text-base')
  })

  it('pesan kesalahan dari Backend tampil di kotak merah (misalnya antrean baru saja diambil loket lain)', async () => {
    dataLoket([tiket('A-001', 'waiting')])
    api.post.mockRejectedValue({ response: { status: 404, data: { message: 'Tidak ada antrian menunggu' } } })
    bukaPanel()
    const tombol = await screen.findByRole('button', { name: /Panggil Berikutnya/ })
    await waitFor(() => expect(tombol.disabled).toBe(false))
    fireEvent.click(tombol)
    expect((await screen.findByRole('alert')).textContent).toContain('Tidak ada antrian menunggu')
  })
})

describe('Panel Loket: pesan berhasil sesuai SRS', () => {
  async function aksi(rows, namaTombol, hasil, sesudah = rows) {
    dataLoket(rows)
    api.post.mockImplementation(async () => {
      daftar = sesudah
      return { data: { data: hasil } }
    })
    bukaPanel()
    const tombol = await screen.findByRole('button', { name: namaTombol })
    await waitFor(() => expect(tombol.disabled).toBe(false))
    fireEvent.click(tombol)
    return waitFor(() => {
      const pesan = document.querySelector('[data-pesan]')
      expect(pesan).toBeTruthy()
      return pesan
    })
  }

  const dilayani = (extra = {}) => tiket('A-001', 'called', { loket: 1, petugas: 'siti.loket1', jumlah_panggil: 1, ...extra })

  it('Panggil Berikutnya → "Berhasil dipanggil" ke loket ini', async () => {
    const pesan = await aksi([tiket('A-001', 'waiting')], /Panggil Berikutnya/, dilayani(), [dilayani()])
    expect(pesan.textContent).toMatch(/Berhasil dipanggil.*A-001 dipanggil ke Loket 01/)
  })

  it('Panggil Ulang → "Berhasil dipanggil ulang"', async () => {
    const pesan = await aksi([dilayani()], /Panggil Ulang/, dilayani({ jumlah_panggil: 2 }))
    expect(pesan.textContent).toMatch(/Berhasil dipanggil ulang.*panggilan ke-2/)
  })

  it('Lewati → "Antrian berhasil dilewati" dan kapan nomor kembali ke antrean', async () => {
    const dilewati = tiket('A-001', 'skipped', { jumlah_lewati: 1, kembali_dalam: 3, maks_lewati: 2 })
    const pesan = await aksi([dilayani()], /Lewati Pasien/, tiket('A-001', 'skipped', { jumlah_lewati: 1 }), [dilewati])
    expect(pesan.textContent).toMatch(/Antrian berhasil dilewati.*kembali ke antrean setelah 3 pasien lain dipanggil/)
    expect(pesan.dataset.pesan).toBe('hijau')
  })

  it('Lewati kedua kali → nomor berstatus Batal, pesan kuning (bukan merah)', async () => {
    const batal = tiket('A-001', 'cancelled', { jumlah_lewati: 2 })
    const pesan = await aksi([dilayani({ jumlah_lewati: 1 })], /Lewati Pasien/, batal, [batal])
    expect(pesan.textContent).toMatch(/Antrian berhasil dilewati.*Batal karena sudah 2 kali dilewati/)
    expect(pesan.dataset.pesan).toBe('amber')
  })

  it('Selesai Melayani → "Selesai"', async () => {
    const selesai = tiket('A-001', 'done', { loket: 1 })
    const pesan = await aksi([dilayani()], /Selesai Melayani/, selesai, [selesai])
    expect(pesan.textContent).toMatch(/^Selesai.*Pelayanan nomor A-001 selesai/)
  })

  it('pesan hilang sendiri setelah beberapa detik', async () => {
    await aksi([tiket('A-001', 'waiting')], /Panggil Berikutnya/, dilayani(), [dilayani()])
    await waitFor(() => expect(document.querySelector('[data-pesan]')).toBeNull(), { timeout: 7000 })
  }, 10000)
})

describe('Panel Loket: nomor yang dilewati (Keputusan 21)', () => {
  it('kartu Dilewati menunjukkan kapan kembali dan punya tombol Panggil Langsung', async () => {
    dataLoket([tiket('A-001', 'skipped', { jumlah_lewati: 1, kembali_dalam: 2, maks_lewati: 2 }), tiket('A-002', 'waiting')])
    const hasil = tiket('A-001', 'called', { loket: 1, petugas: 'siti.loket1', jumlah_lewati: 1 })
    api.post.mockResolvedValue({ data: { data: hasil } })
    const { container } = bukaPanel()
    const tombol = await screen.findByRole('button', { name: 'Panggil langsung A-001' })
    expect(container.querySelector('[data-tiket="A-001"]').textContent).toContain('Kembali setelah 2 pasien')
    await waitFor(() => expect(tombol.disabled).toBe(false))
    fireEvent.click(tombol)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/antrian/A-001/panggil-langsung'))
    expect((await waitFor(() => document.querySelector('[data-pesan]'))).textContent).toMatch(/dipanggil langsung ke Loket 01/)
  })

  it('Panggil Langsung terkunci selama loket masih melayani pasien lain', async () => {
    dataLoket([
      tiket('A-002', 'called', { loket: 1, petugas: 'siti.loket1' }),
      tiket('A-001', 'skipped', { jumlah_lewati: 1, kembali_dalam: 3 }),
    ])
    bukaPanel()
    await waitFor(() => expect(within(kartuDilayani()).getByText('A-002')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Panggil langsung A-001' }).disabled).toBe(true)
  })

  it('nomor yang sudah kembali menunggu juga bisa dipanggil langsung; nomor Batal tidak punya tombol', async () => {
    dataLoket([tiket('A-001', 'waiting', { jumlah_lewati: 1 }), tiket('A-002', 'cancelled', { jumlah_lewati: 2 }), tiket('A-003', 'waiting')])
    const { container } = bukaPanel()
    await screen.findByRole('button', { name: 'Panggil langsung A-001' })
    expect(container.querySelector('[data-tiket="A-001"]').textContent).toContain('Kembali dari dilewati')
    expect(screen.queryByRole('button', { name: 'Panggil langsung A-002' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Panggil langsung A-003' })).toBeNull()
    const batal = container.querySelector('[data-tiket="A-002"]')
    expect(batal.textContent).toMatch(/Batal.*dilewati 2×/)
    expect(batal.className).toContain('bg-slate-100')
    expect(screen.getByRole('button', { name: 'Batal (1)' })).toBeTruthy()
  })

  it('antrean menunggu kosong tetapi ada nomor dilewati: keterangan mengarahkan ke Panggil Langsung', async () => {
    dataLoket([tiket('A-001', 'skipped', { jumlah_lewati: 1, kembali_dalam: 3 }), tiket('A-002', 'done')])
    bukaPanel()
    expect((await screen.findByText(/1 nomor dilewati bisa dipanggil langsung/)).textContent).toBeTruthy()
  })
})

describe('Panel Loket: Socket.io', () => {
  it('perubahan dari loket lain langsung tampil, dan panggilan memuat ulang hitungan nomor dilewati', async () => {
    dataLoket([tiket('A-001', 'skipped', { jumlah_lewati: 1, kembali_dalam: 3 }), tiket('A-002', 'waiting')])
    const { container } = bukaPanel()
    await waitFor(() => expect(container.querySelector('[data-tiket="A-002"]')).toBeTruthy())
    const sebelum = panggilanAntrian()
    daftar = [tiket('A-001', 'skipped', { jumlah_lewati: 1, kembali_dalam: 2 }), tiket('A-002', 'called', { loket: 3 })]
    act(() => socket.kirim('queue:update', { actionType: 'call', queue: tiket('A-002', 'called', { loket: 3 }) }))
    expect(container.querySelector('[data-tiket="A-002"]').textContent).toContain('Loket 03')
    await waitFor(() => expect(panggilanAntrian()).toBe(sebelum + 1))
    await waitFor(() => expect(container.querySelector('[data-tiket="A-001"]').textContent).toContain('Kembali setelah 2 pasien'))
  })

  it('nomor yang kembali ke antrean (siaran "return") berubah menjadi Menunggu', async () => {
    dataLoket([tiket('A-001', 'skipped', { jumlah_lewati: 1, kembali_dalam: 1 })])
    const { container } = bukaPanel()
    await waitFor(() => expect(container.querySelector('[data-tiket="A-001"]')?.dataset.status).toBe('skipped'))
    daftar = [tiket('A-001', 'waiting', { jumlah_lewati: 1 })]
    act(() => socket.kirim('queue:update', { actionType: 'return', queue: tiket('A-001', 'waiting', { jumlah_lewati: 1 }) }))
    expect(container.querySelector('[data-tiket="A-001"]').dataset.status).toBe('waiting')
  })

  it('setelah koneksi putus lalu tersambung lagi, daftar antrian dimuat ulang (F18)', async () => {
    dataLoket([tiket('A-001', 'waiting')])
    bukaPanel()
    await waitFor(() => expect(panggilanAntrian()).toBeGreaterThan(0))
    const sebelum = panggilanAntrian()
    act(() => socket.kirim('connect'))
    await waitFor(() => expect(panggilanAntrian()).toBe(sebelum + 1))
    act(() => socket.kirim('connect'))
    await waitFor(() => expect(panggilanAntrian()).toBe(sebelum + 2))
    // Ruang petugas diberikan Backend dari sesi login; halaman tidak perlu mengirim join per poli.
    expect(socket.emit).not.toHaveBeenCalledWith('join:loket', expect.anything())
  })
})

describe('Panel Loket: <Activity> dan sesi', () => {
  it('pesan dan error lama tidak muncul lagi saat halaman dibuka kembali (<Activity>)', async () => {
    dataLoket([tiket('A-001', 'waiting')])
    api.post.mockRejectedValue({ response: { status: 409, data: { message: 'Masih ada antrean yang sedang dipanggil' } } })
    const tampil = (mode) => (
      <KerangkaDashboard role="petugas">
        <Activity mode={mode}>
          <PanelLoketPage />
        </Activity>
      </KerangkaDashboard>
    )
    const { rerender } = render(tampil('visible'))
    const tombol = await screen.findByRole('button', { name: /Panggil Berikutnya/ })
    await waitFor(() => expect(tombol.disabled).toBe(false))
    fireEvent.click(tombol)
    await screen.findByText('Masih ada antrean yang sedang dipanggil')
    rerender(tampil('hidden'))
    rerender(tampil('visible'))
    await waitFor(() => expect(screen.queryByText('Masih ada antrean yang sedang dipanggil')).toBeNull())
  })

  it('sesi diperiksa berkala dan saat jendela dibuka lagi, walaupun petugas tidak menekan apa pun (B27)', async () => {
    vi.useFakeTimers()
    dataLoket([])
    bukaPanel()
    await act(async () => {})
    const cekSesi = () => api.get.mock.calls.filter(([url]) => url === '/auth/me').length
    expect(cekSesi()).toBe(1)
    await act(async () => {
      vi.advanceTimersByTime(INTERVAL_CEK_SESI)
    })
    expect(cekSesi()).toBe(2)
    await act(async () => {
      vi.advanceTimersByTime(INTERVAL_CEK_SESI)
    })
    expect(cekSesi()).toBe(3)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(cekSesi()).toBe(4)
    expect(INTERVAL_CEK_SESI).toBeLessThanOrEqual(60 * 1000)
  })
})

describe('Manajemen Antrian: Panggil Berikutnya ikut antrean bersama', () => {
  it('tanpa filter poli, panggilan tidak mengirim poli', async () => {
    pathname = '/dashboard/petugas/antrian'
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
      if (String(url).startsWith('/antrian/display')) return Promise.resolve({ data: { success: true, data: { polies: [] } } })
      if (String(url).startsWith('/antrian')) return Promise.resolve({ data: { success: true, data: [tiket('B-001', 'waiting')] } })
      return Promise.resolve({ data: { success: true, data: [] } })
    })
    api.post.mockResolvedValue({ data: { data: tiket('B-001', 'called') } })
    render(
      <KerangkaDashboard role="petugas">
        <ManajemenAntrianPage />
      </KerangkaDashboard>
    )
    const tombol = await screen.findByRole('button', { name: /Panggil Antrian/ })
    fireEvent.click(tombol)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/antrian/panggil', {}))
  })

  it('nomor Batal tampil "BATAL" (bukan Menunggu) dan pil Dilewati / Batal memuat keduanya', async () => {
    pathname = '/dashboard/petugas/antrian'
    const rows = [tiket('A-001', 'skipped', { jumlah_lewati: 1 }), tiket('A-002', 'cancelled', { jumlah_lewati: 2 }), tiket('A-003', 'waiting')]
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
      if (String(url).startsWith('/antrian/display')) return Promise.resolve({ data: { success: true, data: { polies: [] } } })
      if (String(url).startsWith('/antrian')) return Promise.resolve({ data: { success: true, data: rows } })
      return Promise.resolve({ data: { success: true, data: [] } })
    })
    render(
      <KerangkaDashboard role="petugas">
        <ManajemenAntrianPage />
      </KerangkaDashboard>
    )
    const baris = await screen.findByText('A-002')
    expect(baris.closest('tr').textContent).toContain('BATAL')
    fireEvent.click(screen.getByRole('button', { name: 'Dilewati / Batal (2)' }))
    await waitFor(() => expect(screen.queryByText('A-003')).toBeNull())
    expect(screen.getByText('A-001')).toBeTruthy()
    expect(screen.getByText('A-002')).toBeTruthy()
  })
})
