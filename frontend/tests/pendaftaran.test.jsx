import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Activity } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'
import PendaftaranPasienPage from '@/app/dashboard/petugas/pendaftaran/page'

// Pendaftaran Pasien Chat 8: tiket milik loket sendiri (F45), poli/penjamin/tanggal mengikuti tiket,
// dokter dari jadwal hari ini, dan simpan ke tiket yang sedang dilayani (Keputusan 20).

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/dashboard/petugas/pendaftaran',
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

const socket = vi.hoisted(() => {
  const handlers = {}
  return {
    handlers,
    connected: false,
    emit: () => {},
    on: (event, handler) => {
      ;(handlers[event] ||= []).push(handler)
    },
    off: (event, handler) => {
      handlers[event] = (handlers[event] || []).filter((item) => item !== handler)
    },
    disconnect: () => {},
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

const tiket = (tiketreg, extra = {}) => ({
  tiketreg,
  kodebooking: `20261202${tiketreg}`,
  tanggalberobat: '2026-12-02T00:00:00.000Z',
  poli: tiketreg.startsWith('B') ? 'ANAK' : 'UMUM',
  poliRef: tiketreg.startsWith('B')
    ? { kode_poli: 'ANAK', poli: 'Poli Anak', lokasi: 'Lantai 2' }
    : { kode_poli: 'UMUM', poli: 'Poli Umum', lokasi: 'Lantai 1' },
  jenisantrian: 'BPJS',
  status_pendaftaran: 'called',
  loket: 1,
  petugas: 'siti.loket1',
  waktu_dipanggil: '2026-12-02T01:00:00.000Z',
  pasien: null,
  ...extra,
})

const dokterUmum = {
  kode_poli: 'UMUM',
  dokter: [
    { kodedokter: 'DOK-1', namadokter: 'dr. Rahmat Hidayat', hadir: true, jadwal: [{ jam_mulai: '08:00', jam_selesai: '12:00' }] },
    { kodedokter: 'DOK-2', namadokter: 'dr. Sari Lestari', hadir: false, jadwal: [{ jam_mulai: '13:00', jam_selesai: '16:00' }] },
  ],
}

let dipanggil = []
let jadwal = {}
function dataServer({ rows = [], dokter = { UMUM: dokterUmum } } = {}) {
  dipanggil = rows
  jadwal = dokter
  api.get.mockImplementation((url) => {
    if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
    if (url === '/antrian?status=called') return Promise.resolve({ data: { success: true, data: dipanggil } })
    const cocok = /^\/poli\/([^/]+)\/dokter-hari-ini$/.exec(url)
    if (cocok) {
      const data = jadwal[cocok[1]]
      if (data instanceof Error) return Promise.reject(data)
      return Promise.resolve({ data: { success: true, data: data || { kode_poli: cocok[1], dokter: [] } } })
    }
    if (url.startsWith('/pasien/')) {
      return Promise.resolve({
        data: {
          success: true,
          data: {
            norm: '000003',
            nama: 'Budi Hartono',
            nik: '3303010101800003',
            no_bpjs: null,
            tgllahir: '1980-01-01',
            jenis_kelamin: 'L',
            telp: '081200000003',
            alamat: 'Jl. Merdeka 3, Purbalingga',
          },
        },
      })
    }
    return Promise.reject(new Error(`URL tidak terduga: ${url}`))
  })
}

function buka() {
  return render(
    <KerangkaDashboard role="petugas">
      <PendaftaranPasienPage />
    </KerangkaDashboard>
  )
}

const tombolSimpan = () => screen.getByRole('button', { name: 'Simpan Saja' })

function isiPasienBaru() {
  fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
  fireEvent.change(screen.getByPlaceholderText('Nama lengkap sesuai KTP'), { target: { value: 'Rina Wulandari' } })
  fireEvent.click(screen.getByRole('radio', { name: 'Perempuan' }))
  fireEvent.change(screen.getByPlaceholderText('330301...'), { target: { value: '3303014101950006' } })
  fireEvent.change(screen.getByPlaceholderText('0001234567891'), { target: { value: '0001234567896' } })
  fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: '1995-01-01' } })
  fireEvent.change(screen.getByPlaceholderText('0812-3456-7890'), { target: { value: '081234567896' } })
  fireEvent.change(screen.getByPlaceholderText('Jl. MT Haryono No. 14, Purbalingga'), { target: { value: 'Jl. Mawar 6' } })
}

beforeEach(() => {
  for (const key of Object.keys(socket.handlers)) delete socket.handlers[key]
  api.post.mockReset()
  api.put.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('Tiket yang dilayani di halaman Pendaftaran (F45)', () => {
  it('loket yang belum melayani pasien: formulir terkunci, diarahkan ke Panel Loket, tidak membuat tiket', async () => {
    // Loket 2 sedang melayani B001; tiket itu bukan milik Loket 01.
    dataServer({ rows: [tiket('B001', { loket: 2, petugas: 'dewi.loket2' })] })
    buka()

    const info = await screen.findByTestId('tanpa-tiket')
    expect(info.textContent).toMatch(/Loket 01 belum melayani pasien/)
    expect(within(info).getByRole('link', { name: 'Buka Panel Loket' }).getAttribute('href')).toBe('/dashboard/petugas')
    expect(screen.queryByText('B001')).toBeNull()

    expect(screen.getByPlaceholderText('Nama lengkap sesuai KTP').closest('fieldset').disabled).toBe(true)
    expect(tombolSimpan().disabled).toBe(true)
    expect(screen.getByRole('button', { name: /Simpan & Cetak Bukti Pendaftaran/ }).disabled).toBe(true)
    fireEvent.click(tombolSimpan())
    expect(api.post).not.toHaveBeenCalled()
    expect(api.put).not.toHaveBeenCalled()
  })

  it('Backend tidak terhubung: menampilkan pesan gagal muat, bukan "belum melayani"', async () => {
    dataServer()
    api.get.mockImplementation((url) =>
      url === '/auth/me'
        ? Promise.resolve({ data: { success: true, data: petugas } })
        : Promise.reject(new Error('Network Error'))
    )
    buka()
    expect((await screen.findByTestId('tiket-gagal')).textContent).toMatch(/tidak dapat dimuat/)
    expect(screen.queryByTestId('tanpa-tiket')).toBeNull()
    expect(tombolSimpan().disabled).toBe(true)
  })

  it('tiket milik loket ini: poli, penjamin, dan tanggal berobat mengikuti tiket dan tidak bisa diubah', async () => {
    dataServer({ rows: [tiket('B001', { loket: 2, petugas: 'dewi.loket2' }), tiket('A002', { jenisantrian: 'UMUM' })] })
    buka()

    await waitFor(() => expect(screen.getAllByText('A002').length).toBeGreaterThan(0))
    expect(screen.queryByText('B001')).toBeNull()
    const poli = screen.getByLabelText('Poliklinik Tujuan')
    expect(poli.value).toBe('Poli Umum')
    expect(poli.readOnly).toBe(true)
    const tanggal = screen.getByLabelText('Tanggal Berobat')
    expect(tanggal.value).toBe('2 Desember 2026')
    expect(tanggal.readOnly).toBe(true)
    expect(screen.getByRole('radio', { name: /Pasien Umum/ }).checked).toBe(true)
    expect(tombolSimpan().disabled).toBe(false)
  })

  it('daftar dokter dari jadwal hari ini poli tiket: dokter tidak hadir tidak bisa dipilih, tanpa nama contoh', async () => {
    dataServer({ rows: [tiket('A001')] })
    buka()

    const hadir = await screen.findByRole('option', { name: 'dr. Rahmat Hidayat — 08:00–12:00' })
    expect(hadir.disabled).toBe(false)
    expect(screen.getByRole('option', { name: 'dr. Sari Lestari — 13:00–16:00 (tidak hadir)' }).disabled).toBe(true)
    expect(screen.getByRole('option', { name: 'Dokter jaga poliklinik' })).toBeTruthy()
    expect(screen.getByTestId('info-dokter').textContent).toMatch(/1 dokter ditandai tidak hadir/)
    expect(document.body.textContent).not.toMatch(/dr\. Farhan|dr\. Hendra|drg\. Anindya/)
    expect(api.get).toHaveBeenCalledWith('/poli/UMUM/dokter-hari-ini')
  })

  it('poli tanpa jadwal hari ini dan jadwal gagal dimuat tetap bisa memakai dokter jaga', async () => {
    dataServer({ rows: [tiket('A001')], dokter: { UMUM: { kode_poli: 'UMUM', dokter: [] } } })
    const { unmount } = buka()
    await waitFor(() => expect(screen.getByTestId('info-dokter').textContent).toMatch(/Tidak ada jadwal dokter/))
    expect(screen.getByLabelText('Dokter Pemeriksa & Jam Praktik').disabled).toBe(false)
    unmount()

    dataServer({ rows: [tiket('A001')], dokter: { UMUM: Object.assign(new Error('500'), { response: { status: 500 } }) } })
    buka()
    await waitFor(() => expect(screen.getByTestId('info-dokter').textContent).toMatch(/tidak dapat dimuat/))
  })

  it('tiket berganti setelah Selesai di Panel Loket: formulir dikosongkan; panggilan loket lain tidak mengganggu', async () => {
    dataServer({ rows: [tiket('A001')] })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.change(screen.getByPlaceholderText('Nama lengkap sesuai KTP'), { target: { value: 'Pasien A001' } })

    // Loket 2 memanggil B001: tiket loket ini tetap A001 dan isian tetap.
    dipanggil = [tiket('A001'), tiket('B001', { loket: 2, petugas: 'dewi.loket2' })]
    act(() => socket.kirim('queue:update', { actionType: 'call', queue: dipanggil[1] }))
    await new Promise((r) => setTimeout(r, 500))
    expect(screen.getByPlaceholderText('Nama lengkap sesuai KTP').value).toBe('Pasien A001')

    // A001 selesai, lalu loket ini memanggil A003 (Poli Umum, Umum).
    dipanggil = [tiket('B001', { loket: 2, petugas: 'dewi.loket2' }), tiket('A003', { jenisantrian: 'UMUM' })]
    act(() => socket.kirim('queue:update', { actionType: 'done', queue: tiket('A001', { status_pendaftaran: 'done' }) }))
    await waitFor(() => expect(screen.getByTestId('tanpa-tiket')).toBeTruthy())
    act(() => socket.kirim('queue:update', { actionType: 'call', queue: dipanggil[1] }))
    await waitFor(() => expect(screen.getAllByText('A003').length).toBeGreaterThan(0))
    expect(screen.getByPlaceholderText('Nama lengkap sesuai KTP').value).toBe('')
    expect(screen.getByRole('radio', { name: /Pasien Umum/ }).checked).toBe(true)
  })
})

describe('Simpan pendaftaran ke tiket yang sedang dilayani', () => {
  const hasilSimpan = (extra = {}) => ({
    data: {
      success: true,
      data: {
        ...tiket('A001'),
        norm: '000006',
        dokter: 'DOK-1',
        dokterRef: { kodedokter: 'DOK-1', namadokter: 'dr. Rahmat Hidayat' },
        pasien: { norm: '000006', nama: 'Rina Wulandari' },
        pasien_baru: true,
        ...extra,
      },
    },
  })

  it('Pasien Baru disimpan lewat PUT ke tiket loket ini dan menampilkan No. RM baru', async () => {
    dataServer({ rows: [tiket('A001')] })
    api.put.mockResolvedValue(hasilSimpan())
    buka()
    await screen.findByRole('option', { name: /dr\. Rahmat Hidayat/ })
    isiPasienBaru()
    fireEvent.change(screen.getByLabelText('Dokter Pemeriksa & Jam Praktik'), { target: { value: 'DOK-1' } })
    fireEvent.click(tombolSimpan())

    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/No\. RM 000006 untuk tiket A001/))
    expect(api.post).not.toHaveBeenCalled()
    expect(api.put).toHaveBeenCalledTimes(1)
    const [url, isi] = api.put.mock.calls[0]
    expect(url).toBe('/antrian/A001/pendaftaran')
    expect(isi).toMatchObject({
      pasien: { mode: 'baru', norm: '', nama: 'Rina Wulandari', nik: '3303014101950006', jenis_kelamin: 'P' },
      jenisantrian: 'BPJS',
      dokter: 'DOK-1',
    })
  })

  it('Pasien Lama tanpa No. RM tidak dikirim', async () => {
    dataServer({ rows: [tiket('A001')] })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(tombolSimpan())
    expect(screen.getByRole('alert').textContent).toMatch(/Cari pasien lama/)
    expect(api.put).not.toHaveBeenCalled()
  })

  it('Pasien Lama: hasil cari No. RM mengisi seluruh data, lalu dikirim dengan No. RM itu', async () => {
    dataServer({ rows: [tiket('A001')] })
    api.put.mockResolvedValue(hasilSimpan({ norm: '000003', pasien: { norm: '000003' }, pasien_baru: false }))
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.change(screen.getByPlaceholderText(/Masukkan No\. RM pasien/), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: /Cari/ }))
    await waitFor(() => expect(screen.getByPlaceholderText('Nama lengkap sesuai KTP').value).toBe('Budi Hartono'))
    expect(screen.getByPlaceholderText('330301...').value).toBe('3303010101800003')
    expect(screen.getByRole('radio', { name: 'Laki-laki' }).checked).toBe(true)
    expect(screen.getByPlaceholderText('Jl. MT Haryono No. 14, Purbalingga').value).toBe('Jl. Merdeka 3, Purbalingga')

    fireEvent.click(tombolSimpan())
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Data pendaftaran tersimpan dengan No\. RM 000003/))
    expect(api.put.mock.calls[0][1].pasien).toMatchObject({ mode: 'lama', norm: '000003' })
  })

  it('kesalahan isian dari Backend ditampilkan semuanya', async () => {
    dataServer({ rows: [tiket('A001')] })
    api.put.mockRejectedValue({
      response: {
        status: 400,
        data: {
          message: 'NIK harus 16 digit angka sesuai KTP',
          details: { fields: { nik: 'NIK harus 16 digit angka sesuai KTP', telp: 'Nomor telepon wajib diisi' } },
        },
      },
    })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    fireEvent.click(tombolSimpan())
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/NIK harus 16 digit/)
    expect(within(alert).getByText('Nomor telepon wajib diisi')).toBeTruthy()
  })

  it('tiket sudah selesai di perangkat lain (409): pesan Backend tampil dan tiket dimuat ulang', async () => {
    dataServer({ rows: [tiket('A001')] })
    api.put.mockRejectedValue({
      response: { status: 409, data: { message: 'Antrian A001 sudah selesai dilayani; tidak bisa didaftarkan lagi' } },
    })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    dipanggil = []
    fireEvent.click(tombolSimpan())
    expect((await screen.findByRole('alert')).textContent).toMatch(/sudah selesai dilayani/)
    await waitFor(() => expect(screen.getByTestId('tanpa-tiket')).toBeTruthy())
  })

  it('klik ganda yang cepat hanya mengirim satu permintaan', async () => {
    dataServer({ rows: [tiket('A001')] })
    let selesai
    api.put.mockImplementation(() => new Promise((r) => (selesai = r)))
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    const tombol = tombolSimpan()
    fireEvent.click(tombol)
    fireEvent.click(tombol)
    fireEvent.click(screen.getByRole('button', { name: /Memproses|Simpan & Cetak/ }))
    expect(api.put).toHaveBeenCalledTimes(1)
    await act(async () => selesai(hasilSimpan()))
  })

  it('Simpan & Cetak mencetak Bukti Pendaftaran dengan No. RM asli dan nama dokter', async () => {
    dataServer({ rows: [tiket('A001')] })
    api.put.mockResolvedValue(hasilSimpan())
    const isiSaatCetak = []
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      isiSaatCetak.push(document.body.querySelector('[data-testid="bukti-pendaftaran"]')?.textContent || '')
    })
    buka()
    await screen.findByRole('option', { name: /dr\. Rahmat Hidayat/ })
    isiPasienBaru()
    fireEvent.change(screen.getByLabelText('Dokter Pemeriksa & Jam Praktik'), { target: { value: 'DOK-1' } })
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Cetak Bukti Pendaftaran/ }))

    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    const [teks] = isiSaatCetak
    expect(teks).toMatch(/000006/)
    expect(teks).not.toMatch(/Pasien baru/)
    expect(teks).toMatch(/dr\. Rahmat Hidayat/)
    expect(teks).not.toMatch(/DOK-1/)
    expect(teks).toMatch(/Poli Umum/)
    expect(teks).toMatch(/A001/)
    fireEvent(window, new Event('afterprint'))
    print.mockRestore()
  })

  it('pindah menu lalu kembali (<Activity>): isian tetap, pesan lama tidak muncul lagi', async () => {
    dataServer({ rows: [tiket('A001')] })
    api.put.mockResolvedValue(hasilSimpan())
    const tampil = (mode) => (
      <KerangkaDashboard role="petugas">
        <Activity mode={mode}>
          <PendaftaranPasienPage />
        </Activity>
      </KerangkaDashboard>
    )
    const { rerender } = render(tampil('visible'))
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    fireEvent.change(screen.getByPlaceholderText('Nama lengkap sesuai KTP'), { target: { value: 'Rina Wulandari' } })
    fireEvent.click(tombolSimpan())
    await screen.findByRole('status')

    rerender(tampil('hidden'))
    rerender(tampil('visible'))
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    expect(screen.getByPlaceholderText('Nama lengkap sesuai KTP').value).toBe('Rina Wulandari')
  })
})
