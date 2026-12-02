import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Activity } from 'react'
import api from '@/lib/api'
import KioskPilihPoliPage from '@/app/kiosk/daftar/page'
import KioskWelcomePage from '@/app/kiosk/page'
import KioskTiketPage from '@/app/kiosk/tiket/page'

const push = vi.fn()
const replace = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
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

  it('seluruh kartu Pasien BPJS / Pasien Umum bisa disentuh, bukan hanya tombol Tekan Disini', () => {
    push.mockClear()
    api.get.mockResolvedValue({ data: { data: { polies: [] } } })
    render(<KioskWelcomePage />)

    fireEvent.click(screen.getByText('PASIEN UMUM'))
    fireEvent.click(screen.getByRole('button', { name: /Pasien BPJS/ }))

    expect(push).toHaveBeenNthCalledWith(1, '/kiosk/daftar?jenis=umum')
    expect(push).toHaveBeenNthCalledWith(2, '/kiosk/daftar?jenis=bpjs')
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

describe('Kiosk ID per perangkat (F24)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.history.replaceState(null, '', '/kiosk')
    api.get.mockResolvedValue({ data: { data: { polies: [] } } })
  })

  it('tanpa pengaturan memakai ID bawaan KSK-UMH-01', () => {
    render(<KioskWelcomePage />)
    expect(screen.getByTestId('kiosk-id').textContent).toBe('KIOSK ID: KSK-UMH-01')
  })

  it('ID dari alamat pintasan (/kiosk?kiosk=ksk-umh-02) tampil dan tetap dipakai di halaman pilih poli', async () => {
    window.history.replaceState(null, '', '/kiosk?kiosk=ksk-umh-02')
    const awal = render(<KioskWelcomePage />)
    await waitFor(() => expect(screen.getByTestId('kiosk-id').textContent).toBe('KIOSK ID: KSK-UMH-02'))
    awal.unmount()

    // Halaman berikutnya dibuka tanpa ?kiosk= tetapi tetap menampilkan ID perangkat ini.
    window.history.replaceState(null, '', '/kiosk/daftar?jenis=bpjs')
    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByTestId('kiosk-id').textContent).toBe('KIOSK ID: KSK-UMH-02'))
  })

  it('ID yang tidak wajar di alamat diabaikan', async () => {
    window.localStorage.setItem('kiosk_id', 'KSK-UMH-03')
    window.history.replaceState(null, '', '/kiosk?kiosk=%3Cscript%3E')
    render(<KioskWelcomePage />)
    await act(async () => {})
    expect(screen.getByTestId('kiosk-id').textContent).toBe('KIOSK ID: KSK-UMH-03')
  })
})

describe('Kiosk 2 - Pilih poliklinik', () => {
  // Data GET /api/kiosk sudah berurutan dari Backend: Buka dulu, lalu urutan Admin (Poli Umum = 1, Poli Anak = 2).
  const dokterUmum = { kodedokter: 'DOK-1', namadokter: 'dr. Rahmat', spesialisasi: 'Umum', hadir: true, jam_mulai: '00:00', jam_selesai: '23:59' }
  const daftarPoli = [
    { kode_poli: 'UMUM', poli: 'Poli Umum', aktifonline: 1, urutan: 1, deskripsi: 'Poliklinik umum', dokter: [dokterUmum], kuota: 40, sisa_kuota: 30, penuh: false },
    { kode_poli: 'ANAK', poli: 'Poli Anak', aktifonline: 1, urutan: 2, deskripsi: 'Poliklinik anak', dokter: [], kuota: 20, sisa_kuota: 5, penuh: false },
    { kode_poli: 'GIGI', poli: 'Poli Gigi', aktifonline: 0, urutan: 3, deskripsi: 'Poliklinik gigi', dokter: [], kuota: null, sisa_kuota: null, penuh: false },
  ]
  const poliPenuh = { kode_poli: 'OBGYN', poli: 'Poli Kandungan', aktifonline: 1, urutan: 4, dokter: [dokterUmum], kuota: 2, sisa_kuota: 0, penuh: true }
  const dataKiosk = (polies) => ({ data: { success: true, data: { ringkasan: { bpjs: 0, umum: 0, menunggu: 0 }, polies } } })
  const tiketA033 = {
    data: {
      success: true,
      data: {
        tiketreg: 'A-033',
        noantripoli: 33,
        poli: 'UMUM',
        jenisantrian: 'BPJS',
        sisa_antrian: 7,
        poliRef: { kode_poli: 'UMUM', poli: 'Poli Umum', lokasi: 'Lantai 1' },
      },
    },
  }

  beforeEach(() => {
    api.get.mockReset()
    api.post.mockReset()
    push.mockClear()
    window.sessionStorage.clear()
  })

  it('setiap kartu poli memakai ikon sesuai poli: Poli Umum berbeda dengan Poli Penyakit Dalam', async () => {
    api.get.mockResolvedValue(
      dataKiosk([
        ...daftarPoli,
        { kode_poli: 'INTERNA', poli: 'Poli Penyakit Dalam', aktifonline: 1, urutan: 5, dokter: [dokterUmum], kuota: 40, sisa_kuota: 30, penuh: false },
      ]),
    )
    const { container } = render(<KioskPilihPoliPage />)

    await waitFor(() => expect(screen.getByText('Poli Penyakit Dalam')).toBeTruthy())
    const ikon = [...container.querySelectorAll('[data-ikon-poli]')].map((el) => el.dataset.ikonPoli)
    expect(ikon).toEqual(['umum', 'anak', 'gigi', 'dalam'])
  })

  it('jam di Kiosk memakai format lengkap jam:menit:detik WIB', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(screen.getByText(/^\d{2}:\d{2}:\d{2} WIB$/)).toBeTruthy())
  })

  it('menampilkan poli sesuai urutan dari backend tanpa diurutkan ulang menurut nama', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(screen.getByText('Poli Gigi')).toBeTruthy())

    const urutan = screen.getAllByText(/^Poli (Anak|Umum|Gigi)$/).map((el) => el.textContent)
    expect(urutan).toEqual(['Poli Umum', 'Poli Anak', 'Poli Gigi'])
    expect(screen.getAllByText('BUKA')).toHaveLength(2)
    expect(screen.getAllByText('TUTUP')).toHaveLength(1)
    expect(screen.getByText(/POLI BUKA: 2/)).toBeTruthy()
    expect(api.get).toHaveBeenCalledWith('/kiosk')
  })

  it('kartu poli menampilkan dokter dan jam praktek hari ini serta sisa kuota yang tinggal sedikit', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(screen.getByText('dr. Rahmat · 00:00–23:59')).toBeTruthy())
    expect(screen.getByText('Sisa 5')).toBeTruthy()
    expect(screen.getByText('Tidak ada jadwal praktek hari ini')).toBeTruthy()
  })

  it('menampilkan pesan kosong bila belum ada poli terdaftar', async () => {
    api.get.mockResolvedValue(dataKiosk([]))
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(screen.getByText('Belum ada data poliklinik yang terdaftar.')).toBeTruthy())
  })

  it('mengirim POST /api/antrian dengan kunci pasien saat poli buka disentuh, lalu pindah ke halaman tiket', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    api.post.mockResolvedValueOnce(tiketA033)

    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())
    fireEvent.click(screen.getByText('Poli Umum'))

    await waitFor(() => expect(push).toHaveBeenCalledWith('/kiosk/tiket?tiket=A-033'))
    expect(api.post).toHaveBeenCalledWith('/antrian', { poli: 'UMUM', jenisantrian: 'BPJS', kunci: expect.stringMatching(/^kiosk-/) })
    const tersimpan = JSON.parse(window.sessionStorage.getItem('kiosk_last_ticket'))
    expect(tersimpan).toMatchObject({ tiketreg: 'A-033', nama_poli: 'Poli Umum', lokasi_poli: 'Lantai 1', sisa_antrian: 7, jenis_pasien: 'BPJS' })
  })

  it('penanda POLI BUKA & jam berwarna hijau saat tersambung dan merah saat koneksi ke server terputus', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    const { container } = render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())
    const penanda = () => container.querySelector('[data-status-koneksi]')

    expect(penanda().dataset.statusKoneksi).toBe('tersambung')
    expect(penanda().className).toContain('timbul-hijau')

    act(() => socket.handlers.disconnect('transport close'))
    expect(penanda().dataset.statusKoneksi).toBe('terputus')
    expect(penanda().className).toContain('timbul-merah')
    expect(screen.getByText('TERPUTUS')).toBeTruthy()
    expect(screen.getByText(/^\d{2}:\d{2}:\d{2} WIB$/)).toBeTruthy()

    act(() => socket.handlers.connect())
    expect(penanda().dataset.statusKoneksi).toBe('tersambung')
    expect(screen.getByText(/POLI BUKA: 2/)).toBeTruthy()
  })

  it('server tidak bisa dihubungi saat halaman dibuka → penanda merah', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    const { container } = render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())

    act(() => socket.handlers.connect_error(new Error('xhr poll error')))
    expect(container.querySelector('[data-status-koneksi]').dataset.statusKoneksi).toBe('terputus')
  })

  it('saat Kiosk terputus, menyentuh poli buka tidak mengambil tiket dan mengarahkan ke petugas informasi', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())

    act(() => socket.handlers.disconnect('transport close'))
    fireEvent.click(screen.getByText('Poli Umum'))

    expect(screen.getByText('KIOSK SEDANG TERPUTUS')).toBeTruthy()
    expect(screen.getByText(/hubungi petugas informasi di samping kiosk/)).toBeTruthy()
    expect(screen.queryByText(/pilih poliklinik lain/)).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('sentuhan ganda yang cepat hanya mengirim satu permintaan tiket', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    let selesai
    api.post.mockReturnValueOnce(new Promise((resolve) => (selesai = resolve)))

    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())
    fireEvent.click(screen.getByText('Poli Umum'))
    fireEvent.click(screen.getByText('Poli Umum'))
    fireEvent.click(screen.getByText('Poli Anak'))
    expect(api.post).toHaveBeenCalledTimes(1)

    await act(async () => selesai(tiketA033))
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
  })

  it('kartu poli bisa dipakai dengan keyboard dan pembaca layar (F42): role tombol, label jelas, Enter mengambil tiket', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    api.post.mockResolvedValueOnce(tiketA033)
    render(<KioskPilihPoliPage />)
    const kartu = await screen.findByRole('button', { name: /^Poli Umum, buka/ })
    expect(kartu.tabIndex).toBe(0)
    expect(kartu.getAttribute('aria-label')).toMatch(/Tekan untuk mengambil tiket/)
    fireEvent.keyDown(kartu, { key: 'Enter' })
    await waitFor(() => expect(push).toHaveBeenCalledWith('/kiosk/tiket?tiket=A-033'))
  })

  it('poli tutup yang disentuh menampilkan peringatan Kiosk 4 tanpa mengambil tiket', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Gigi')).toBeTruthy())

    fireEvent.click(screen.getByText('Poli Gigi'))

    expect(screen.getByText('POLIKLINIK SEDANG TUTUP')).toBeTruthy()
    expect(screen.getByRole('dialog').textContent).toContain('tidak ada jadwal praktek dokter hari ini')
    expect(api.post).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText('KEMBALI PILIH POLI LAIN'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('poli penuh tampil dengan tanda PENUH dan menampilkan peringatan kuota saat disentuh', async () => {
    api.get.mockResolvedValue(dataKiosk([...daftarPoli, poliPenuh]))
    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('PENUH')).toBeTruthy())

    fireEvent.click(screen.getByText('Poli Kandungan'))
    expect(screen.getByText('KUOTA ANTRIAN PENUH')).toBeTruthy()
    expect(screen.getByRole('dialog').textContent).toContain('Pukul 00:00 – 23:59 WIB')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('menampilkan peringatan kuota penuh bila Backend menolak dengan POLI_FULL, dan kunci yang sama dipakai saat mencoba lagi', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    api.post.mockRejectedValueOnce({
      response: { status: 409, data: { success: false, message: 'Kuota antrian poli hari ini sudah penuh', details: { code: 'POLI_FULL' } } },
    })
    api.post.mockResolvedValueOnce(tiketA033)

    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())
    fireEvent.click(screen.getByText('Poli Umum'))

    await waitFor(() => expect(screen.getByText('KUOTA ANTRIAN PENUH')).toBeTruthy())
    fireEvent.click(screen.getByText('KEMBALI PILIH POLI LAIN'))
    fireEvent.click(screen.getByText('Poli Umum'))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    expect(api.post.mock.calls[1][1].kunci).toBe(api.post.mock.calls[0][1].kunci)
  })

  it('peringatan menutup sendiri setelah 30 detik', async () => {
    vi.useFakeTimers()
    try {
      api.get.mockResolvedValue(dataKiosk(daftarPoli))
      render(<KioskPilihPoliPage />)
      await act(async () => {})
      await act(async () => {})
      fireEvent.click(screen.getByText('Poli Gigi'))
      expect(screen.getByRole('dialog')).toBeTruthy()

      await act(async () => {
        vi.advanceTimersByTime(29000)
      })
      expect(screen.getByRole('dialog').textContent).toContain('dalam 1 detik')
      await act(async () => {
        vi.advanceTimersByTime(1000)
      })
      await act(async () => {})
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('daftar poli dimuat ulang tanpa refresh saat poli dibuka/ditutup Admin atau ada tiket baru', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    render(<KioskPilihPoliPage />)
    await waitFor(() => expect(screen.getByText('Poli Gigi')).toBeTruthy())

    api.get.mockResolvedValue(dataKiosk([{ ...daftarPoli[2], aktifonline: 1 }, daftarPoli[0], daftarPoli[1]]))
    await act(async () => {
      socket.handlers['poli:update']({ actionType: 'status' })
    })
    await waitFor(() => expect(screen.getAllByText('BUKA')).toHaveLength(3))

    const sebelum = api.get.mock.calls.length
    await act(async () => {
      socket.handlers['queue:update']({ actionType: 'create' })
    })
    expect(api.get.mock.calls.length).toBe(sebelum + 1)
  })

  it('pilihan pasien sebelumnya tidak muncul lagi untuk pasien berikutnya (<Activity> Next.js 16)', async () => {
    api.get.mockResolvedValue(dataKiosk(daftarPoli))
    api.post.mockResolvedValue(tiketA033)
    const { rerender } = render(
      <Activity mode="visible">
        <KioskPilihPoliPage />
      </Activity>
    )
    await waitFor(() => expect(screen.getByText('Poli Gigi')).toBeTruthy())
    fireEvent.click(screen.getByText('Poli Gigi'))
    expect(screen.getByRole('dialog')).toBeTruthy()

    fireEvent.click(screen.getByText('KEMBALI PILIH POLI LAIN'))
    fireEvent.click(screen.getByText('Poli Umum'))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    const kunciPertama = api.post.mock.calls[0][1].kunci

    // Pasien pertama pindah ke halaman tiket, lalu pasien berikutnya membuka halaman ini lagi.
    fireEvent.click(screen.getByText('Poli Gigi'))
    rerender(
      <Activity mode="hidden">
        <KioskPilihPoliPage />
      </Activity>
    )
    rerender(
      <Activity mode="visible">
        <KioskPilihPoliPage />
      </Activity>
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('Sedang mencetak tiket antrian...')).toBeNull()

    fireEvent.click(screen.getByText('Poli Umum'))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    expect(api.post.mock.calls[1][1].kunci).not.toBe(kunciPertama)
  })
})

describe('Kiosk 3 - Tiket Tercetak', () => {
  const tiket = (nomor, tambahan = {}) => ({
    tiketreg: nomor,
    kodebooking: `20261129-${nomor}`,
    nama_poli: 'Poli Penyakit Dalam',
    lokasi_poli: 'Lantai 2',
    sisa_antrian: 4,
    jenis_pasien: 'BPJS',
    disimpan_pada: Date.now(),
    ...tambahan,
  })
  const simpan = (data) => window.sessionStorage.setItem('kiosk_last_ticket', JSON.stringify(data))

  beforeEach(() => {
    window.sessionStorage.clear()
    push.mockClear()
    replace.mockClear()
    window.print = vi.fn()
  })

  it('menampilkan tiket dari halaman pilih poli dengan arahan menunggu panggilan ke loket', () => {
    simpan(tiket('D-033'))
    render(<KioskTiketPage />)

    expect(screen.getAllByText('D-033').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('PASIEN BPJS KESEHATAN')).toBeTruthy()
    // Nama poli tampil di layar dan di lembar cetak.
    expect(screen.getAllByText('POLI PENYAKIT DALAM').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('4 Pasien')).toBeTruthy()
    expect(screen.getAllByText('Tunggu panggilan ke loket').length).toBeGreaterThanOrEqual(1)
    // Loket belum diketahui saat tiket diambil (diumumkan di TV saat dipanggil).
    expect(screen.queryByText('Loket Tujuan')).toBeNull()
  })

  it('tombol selesai kembali ke layar awal dan menghapus tiket agar tidak tampil lagi', () => {
    simpan(tiket('A-001'))
    render(<KioskTiketPage />)

    fireEvent.click(screen.getByText('SELESAI / AMBIL TIKET SEKARANG'))
    expect(push).toHaveBeenCalledWith('/kiosk')
    expect(window.sessionStorage.getItem('kiosk_last_ticket')).toBeNull()
  })

  it('tanpa tiket tersimpan kembali ke layar awal, tidak menampilkan tiket contoh', () => {
    const { container } = render(<KioskTiketPage />)
    expect(replace).toHaveBeenCalledWith('/kiosk')
    expect(container.textContent).not.toContain('A-001')
  })

  it('tiket yang tersimpan lebih dari 10 menit tidak ditampilkan lagi', () => {
    simpan(tiket('A-005', { disimpan_pada: Date.now() - 11 * 60 * 1000 }))
    const { container } = render(<KioskTiketPage />)
    expect(replace).toHaveBeenCalledWith('/kiosk')
    expect(container.textContent).not.toContain('A-005')
  })

  it('lembar cetak 58 mm memuat identitas RS, nomor, poli, dan arahan ke loket', () => {
    simpan(tiket('B-002', { jenis_pasien: 'UMUM' }))
    const { container } = render(<KioskTiketPage />)
    const lembar = container.querySelector('.cetak-tiket-58')
    expect(lembar).toBeTruthy()
    expect(lembar.textContent).toContain('B-002')
    expect(lembar.textContent).toContain('Pasien Umum')
    expect(lembar.textContent).toContain('POLI PENYAKIT DALAM')
    expect(lembar.textContent).toContain('Tunggu panggilan ke loket')
    expect(lembar.textContent).toContain('Purbalingga')
  })

  it('tiket dicetak otomatis satu kali saja walaupun layar tiket dibuka lagi', async () => {
    vi.useFakeTimers()
    try {
      simpan(tiket('A-010'))
      const pertama = render(<KioskTiketPage />)
      await act(async () => {
        vi.advanceTimersByTime(500)
      })
      expect(window.print).toHaveBeenCalledTimes(1)
      pertama.unmount()

      render(<KioskTiketPage />)
      await act(async () => {
        vi.advanceTimersByTime(500)
      })
      expect(window.print).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('kembali otomatis ke layar awal setelah 15 detik tanpa sentuhan', async () => {
    vi.useFakeTimers()
    try {
      simpan(tiket('A-011'))
      render(<KioskTiketPage />)
      for (let i = 0; i < 15; i += 1) {
        await act(async () => {
          vi.advanceTimersByTime(1000)
        })
      }
      expect(push).toHaveBeenCalledWith('/kiosk')
    } finally {
      vi.useRealTimers()
    }
  })

  it('pasien berikutnya melihat tiketnya sendiri, bukan tiket pasien sebelumnya (<Activity> Next.js 16)', async () => {
    vi.useFakeTimers()
    try {
      simpan(tiket('A-020'))
      const { rerender } = render(
        <Activity mode="visible">
          <KioskTiketPage />
        </Activity>
      )
      expect(screen.getAllByText('A-020').length).toBeGreaterThanOrEqual(1)
      await act(async () => {
        vi.advanceTimersByTime(5000)
      })

      rerender(
        <Activity mode="hidden">
          <KioskTiketPage />
        </Activity>
      )
      // Pasien berikutnya mengambil tiket di halaman pilih poli.
      simpan(tiket('C-007', { nama_poli: 'Poli Kandungan' }))
      rerender(
        <Activity mode="visible">
          <KioskTiketPage />
        </Activity>
      )

      expect(screen.queryByText('A-020')).toBeNull()
      expect(screen.getAllByText('C-007').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('15s')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('Alamat Backend', () => {
  it('halaman Kiosk memanggil Backend lewat alamat relatif, bukan localhost', async () => {
    api.get.mockReset()
    api.get.mockResolvedValue({ data: { success: true, data: { polies: [] } } })
    render(<KioskPilihPoliPage />)

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/kiosk'))
    expect(JSON.stringify(api.get.mock.calls)).not.toContain('localhost')
  })
})
