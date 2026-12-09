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

// Data pasien demo (sama dengan seed Backend) dan pencarian sederhana seperti GET /api/pasien?cari=.
const pasienDemo = (norm, nama, nik, extra = {}) => ({
  norm,
  nama,
  nik,
  no_bpjs: null,
  tgllahir: '1980-01-01',
  jenis_kelamin: 'L',
  telp: `0812000000${norm.slice(-2)}`,
  alamat: `Jl. Merdeka ${Number(norm)}, Purbalingga`,
  ...extra,
})
const DATA_PASIEN = [
  pasienDemo('000001', 'Ahmad Sutrisno', '3303010101800001', { no_bpjs: '0001234567801' }),
  pasienDemo('000002', 'Siti Aminah', '3303014101850002', { jenis_kelamin: 'P' }),
  pasienDemo('000003', 'Budi Hartono', '3303010101800003', { alamat: 'Jl. Merdeka 3, Purbalingga' }),
  pasienDemo('000008', 'Budi Santoso', '3303010101900008', { tgllahir: '1990-01-01' }),
]
let cariTertunda = null
function cariPasienPalsu(kata = '') {
  if (cariTertunda) return cariTertunda
  const q = kata.trim()
  if (!/^[\d\s.-]+$/.test(q) && q.length < 3) {
    return Promise.reject({ response: { status: 400, data: { message: 'Nama pasien minimal 3 huruf' } } })
  }
  if (q === 'Pasien') {
    const banyak = Array.from({ length: 10 }, (_, i) => pasienDemo(String(100 + i).padStart(6, '0'), `Pasien ${i}`, `33030101019000${10 + i}`))
    return Promise.resolve({ data: { success: true, data: { pasien: banyak, lebih: true } } })
  }
  const angka = q.replace(/[\s.-]/g, '')
  const pasien = DATA_PASIEN.filter((p) =>
    /^\d+$/.test(angka)
      ? p.norm === angka.padStart(6, '0') || p.nik === angka || p.no_bpjs === angka
      : p.nama.toLowerCase().includes(q.toLowerCase())
  )
  return Promise.resolve({ data: { success: true, data: { pasien, lebih: false } } })
}

let dipanggil = []
let jadwal = {}
function dataServer({ rows = [], dokter = { UMUM: dokterUmum } } = {}) {
  dipanggil = rows
  jadwal = dokter
  api.get.mockImplementation((url, opsi) => {
    if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
    if (url === '/antrian?status=called') return Promise.resolve({ data: { success: true, data: dipanggil } })
    const cocok = /^\/poli\/([^/]+)\/dokter-hari-ini$/.exec(url)
    if (cocok) {
      const data = jadwal[cocok[1]]
      if (data instanceof Error) return Promise.reject(data)
      return Promise.resolve({ data: { success: true, data: data || { kode_poli: cocok[1], dokter: [] } } })
    }
    if (url === '/pasien') return cariPasienPalsu(opsi?.params?.cari)
    if (url.startsWith('/pasien/')) {
      const pasien = DATA_PASIEN.find((p) => p.norm === decodeURIComponent(url.slice(8)))
      return pasien
        ? Promise.resolve({ data: { success: true, data: pasien } })
        : Promise.reject({ response: { status: 404, data: { message: 'Pasien tidak ditemukan' } } })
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
  cariTertunda = null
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
    fireEvent.change(screen.getByPlaceholderText(/Cari No\. RM, NIK/), { target: { value: '3' } })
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

describe('Pasien Lama dan Pasien Baru (Chat 8 Langkah 4)', () => {
  const nama = () => screen.getByPlaceholderText('Nama lengkap sesuai KTP')
  const kotakCari = () => screen.getByPlaceholderText(/Cari No\. RM, NIK/)
  async function siap() {
    dataServer({ rows: [tiket('A001')] })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
  }
  function cari(kata) {
    fireEvent.change(kotakCari(), { target: { value: kata } })
    fireEvent.click(screen.getByRole('button', { name: 'Cari Pasien' }))
  }

  it('cari nama: daftar hasil ditampilkan dulu, pilih mengisi seluruh data, Ganti Pasien kembali ke daftar', async () => {
    await siap()
    cari('budi')
    const daftar = await screen.findByRole('list', { name: 'Hasil cari pasien lama' })
    expect(within(daftar).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText(/2 pasien ditemukan untuk "budi"/)).toBeTruthy()
    expect(nama().value).toBe('')

    fireEvent.click(screen.getByRole('button', { name: 'Pilih Budi Santoso (No. RM 000008)' }))
    expect(nama().value).toBe('Budi Santoso')
    expect(screen.getByPlaceholderText('330301...').value).toBe('3303010101900008')
    expect(document.querySelector('input[type="date"]').value).toBe('1990-01-01')
    expect(screen.getByPlaceholderText('0812-3456-7890').value).toBe('081200000008')
    expect(screen.getByText('000008', { selector: 'span' })).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Hasil cari pasien lama' })).toBeNull()

    // Data pasien lama tetap bisa diperbarui.
    fireEvent.change(screen.getByPlaceholderText('0812-3456-7890'), { target: { value: '081377778888' } })
    expect(screen.getByPlaceholderText('0812-3456-7890').value).toBe('081377778888')

    fireEvent.click(screen.getByRole('button', { name: 'Ganti Pasien' }))
    expect(nama().value).toBe('')
    expect(screen.getByRole('list', { name: 'Hasil cari pasien lama' })).toBeTruthy()
  })

  it('cari NIK atau No. RM yang cocok persis langsung memilih pasiennya', async () => {
    await siap()
    cari('3303 0141 0185 0002')
    await waitFor(() => expect(nama().value).toBe('Siti Aminah'))
    expect(screen.getByRole('radio', { name: 'Perempuan' }).checked).toBe(true)
    expect(api.get).toHaveBeenCalledWith('/pasien', { params: { cari: '3303 0141 0185 0002' } })

    cari('1')
    await waitFor(() => expect(nama().value).toBe('Ahmad Sutrisno'))
    expect(screen.getByPlaceholderText('0001234567891').value).toBe('0001234567801')
  })

  it('tidak ditemukan, kata terlalu pendek, dan hasil terlalu banyak diberi keterangan', async () => {
    await siap()
    cari('Joko')
    expect((await screen.findByRole('status')).textContent).toMatch(/“Joko” tidak ditemukan/)
    expect(nama().value).toBe('')

    cari('Bu')
    expect((await screen.findByRole('alert')).textContent).toMatch(/minimal 3 huruf/)

    cari('Pasien')
    expect(await screen.findByText(/Menampilkan 10 pasien pertama untuk "Pasien"/)).toBeTruthy()
  })

  it('pindah tab mengosongkan data pasien tab sebelumnya, isian kunjungan tetap', async () => {
    await siap()
    fireEvent.change(screen.getByPlaceholderText(/Catatan keluhan/), { target: { value: 'Demam' } })
    fireEvent.click(screen.getByRole('radio', { name: /Pasien Umum/ }))
    cari('3')
    await waitFor(() => expect(nama().value).toBe('Budi Hartono'))

    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    expect(nama().value).toBe('')
    expect(screen.getByPlaceholderText('330301...').value).toBe('')
    expect(screen.getByPlaceholderText('Jl. MT Haryono No. 14, Purbalingga').value).toBe('')
    expect(screen.getByRole('radio', { name: 'Laki-laki' }).checked).toBe(false)
    expect(screen.getByText('Dibuat otomatis saat disimpan')).toBeTruthy()
    expect(screen.queryByText(/PASIEN DITEMUKAN/)).toBeNull()
    expect(screen.getByPlaceholderText(/Catatan keluhan/).value).toBe('Demam')
    expect(screen.getByRole('radio', { name: /Pasien Umum/ }).checked).toBe(true)

    fireEvent.change(nama(), { target: { value: 'Pasien Baru Ketik' } })
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Lama/ }))
    expect(nama().value).toBe('')
    expect(kotakCari().value).toBe('')
    expect(screen.getByText('Cari pasien lama terlebih dahulu')).toBeTruthy()
  })

  it('jawaban pencarian yang terlambat setelah pindah tab tidak mengisi formulir', async () => {
    await siap()
    let jawab
    cariTertunda = new Promise((r) => (jawab = r))
    cari('3')
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    await act(async () => jawab({ data: { success: true, data: { pasien: [DATA_PASIEN[2]], lebih: false } } }))
    expect(nama().value).toBe('')
  })

  it('Pasien Baru dengan NIK terdaftar diberi tahu dan diarahkan ke Pasien Lama', async () => {
    await siap()
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    fireEvent.change(screen.getByPlaceholderText('330301...'), { target: { value: '3303010101800099' } })
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByTestId('nik-terdaftar')).toBeNull()

    fireEvent.change(screen.getByPlaceholderText('330301...'), { target: { value: '3303010101800003' } })
    const peringatan = await screen.findByTestId('nik-terdaftar')
    expect(peringatan.textContent).toMatch(/NIK ini sudah terdaftar atas Budi Hartono \(No\. RM 000003\)/)

    // NIK diubah lagi: peringatan hilang.
    fireEvent.change(screen.getByPlaceholderText('330301...'), { target: { value: '330301010180000' } })
    await waitFor(() => expect(screen.queryByTestId('nik-terdaftar')).toBeNull())
    fireEvent.change(screen.getByPlaceholderText('330301...'), { target: { value: '3303010101800003' } })

    fireEvent.click(await screen.findByRole('button', { name: 'Buka di Pasien Lama' }))
    await waitFor(() => expect(nama().value).toBe('Budi Hartono'))
    expect(screen.getByRole('tab', { name: /Pasien Lama/ }).getAttribute('aria-selected')).toBe('true')
    expect(kotakCari().value).toBe('000003')
    expect(screen.queryByTestId('nik-terdaftar')).toBeNull()
  })

  it('NIK ganda ditolak Backend saat simpan: tombol membuka data pasien lamanya', async () => {
    await siap()
    api.put.mockRejectedValue({
      response: {
        status: 409,
        data: {
          message: 'NIK sudah terdaftar atas pasien Budi Hartono (No. RM 000003). Gunakan menu Pasien Lama.',
          details: { field: 'nik', norm: '000003' },
        },
      },
    })
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    fireEvent.change(nama(), { target: { value: 'Budi H' } })
    fireEvent.click(tombolSimpan())
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/NIK sudah terdaftar atas pasien Budi Hartono/)
    fireEvent.click(within(alert).getByRole('button', { name: 'Buka di Pasien Lama (No. RM 000003)' }))
    await waitFor(() => expect(nama().value).toBe('Budi Hartono'))
    expect(screen.getByRole('tab', { name: /Pasien Lama/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Sesudah simpan dan koreksi (Chat 8 Langkah 5)', () => {
  const nama = () => screen.getByPlaceholderText('Nama lengkap sesuai KTP')
  const rina = {
    norm: '000006',
    nama: 'Rina Wulandari',
    nik: '3303014101950006',
    no_bpjs: '0001234567896',
    tgllahir: '1995-01-01',
    jenis_kelamin: 'P',
    telp: '081234567896',
    alamat: 'Jl. Mawar 6',
  }
  const jawabSimpan = (extra = {}) => ({
    data: {
      success: true,
      data: { ...tiket('A001'), norm: '000006', pasien: rina, pasien_baru: true, dokterRef: null, ...extra },
    },
  })

  it('Pasien Baru tersimpan: pesan melayang dengan No. RM dan tautan Panel Loket, lalu pindah ke Pasien Lama', async () => {
    dataServer({ rows: [tiket('A001')] })
    api.put.mockResolvedValueOnce(jawabSimpan())
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    isiPasienBaru()
    // NIK diketik dengan spasi; Backend menyimpannya tanpa spasi.
    fireEvent.change(screen.getByPlaceholderText('330301...'), { target: { value: '3303 0141 0195 0006' } })
    fireEvent.click(tombolSimpan())

    const pesan = await screen.findByTestId('pesan-simpan')
    expect(pesan.textContent).toMatch(/Pasien baru terdaftar dengan No\. RM 000006 untuk tiket A001/)
    expect(within(pesan).getByRole('link', { name: 'Selesaikan di Panel Loket' }).getAttribute('href')).toBe('/dashboard/petugas')
    expect(pesan.closest('[role="status"]').className).toMatch(/fixed/)

    expect(screen.getByRole('tab', { name: /Pasien Lama/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('000006', { selector: 'span.tabular-nums' })).toBeTruthy()
    expect(screen.getByText(/PASIEN DITEMUKAN/)).toBeTruthy()
    expect(screen.getByPlaceholderText('330301...').value).toBe('3303014101950006')
    expect(nama().value).toBe('Rina Wulandari')
    await waitFor(() => expect(screen.getByTestId('tiket-terdaftar').textContent).toMatch(/Sudah didaftarkan · No\. RM 000006/))

    // Koreksi: dikirim sebagai Pasien Lama dengan No. RM yang sama, tidak membuat pasien kedua.
    api.put.mockResolvedValueOnce(jawabSimpan({ pasien: { ...rina, telp: '081299998888' }, pasien_baru: false }))
    fireEvent.change(screen.getByPlaceholderText('0812-3456-7890'), { target: { value: '081299998888' } })
    fireEvent.click(tombolSimpan())
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2))
    expect(api.put.mock.calls[1][1].pasien).toMatchObject({ mode: 'lama', norm: '000006', telp: '081299998888' })
    await waitFor(() => expect(screen.getByTestId('pesan-simpan').textContent).toMatch(/Data pendaftaran tersimpan dengan No\. RM 000006/))
  })

  it('tiket yang sudah didaftarkan dibuka lagi: pasien, dokter, dan keterangan tiket terisi untuk koreksi', async () => {
    dataServer({ rows: [tiket('A001', { norm: '000003', dokter: 'DOK-1', keterangan: 'Kontrol tensi', jenisantrian: 'UMUM' })] })
    buka()
    await waitFor(() => expect(nama().value).toBe('Budi Hartono'))
    expect(screen.getByRole('tab', { name: /Pasien Lama/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText(/PASIEN DITEMUKAN/)).toBeTruthy()
    expect(screen.getByTestId('tiket-terdaftar').textContent).toMatch(/No\. RM 000003/)
    expect(screen.getByPlaceholderText(/Catatan keluhan/).value).toBe('Kontrol tensi')
    expect(screen.getByRole('radio', { name: /Pasien Umum/ }).checked).toBe(true)
    await waitFor(() => expect(screen.getByLabelText('Dokter Pemeriksa & Jam Praktik').value).toBe('DOK-1'))
    expect(api.get).toHaveBeenCalledWith('/pasien/000003')
  })

  it('tiket baru tanpa pasien tidak membuka data pasien apa pun', async () => {
    dataServer({ rows: [tiket('A001')] })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    await new Promise((r) => setTimeout(r, 50))
    expect(api.get.mock.calls.some(([url]) => url.startsWith('/pasien'))).toBe(false)
    expect(screen.queryByTestId('tiket-terdaftar')).toBeNull()
  })

  it('pesan galat dibawa ke layar karena tombol Simpan berada di bawah formulir', async () => {
    const gulir = vi.fn()
    Element.prototype.scrollIntoView = gulir
    dataServer({ rows: [tiket('A001')] })
    api.put.mockRejectedValue({ response: { status: 400, data: { message: 'NIK wajib diisi' } } })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    fireEvent.click(tombolSimpan())
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(gulir).toHaveBeenCalled())
    expect(gulir.mock.contexts.at(-1)).toBe(alert)
    delete Element.prototype.scrollIntoView
  })

  it('NIK dan No. BPJS yang ditempel dengan spasi/titik/tanda hubung disimpan angkanya saja, tanpa terpotong', async () => {
    dataServer({ rows: [tiket('A001')] })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    const nik = screen.getByPlaceholderText('330301...')
    const bpjs = screen.getByPlaceholderText('0001234567891')
    expect(nik.getAttribute('maxlength')).toBeNull()
    fireEvent.change(nik, { target: { value: '3303 0141.0195-0006' } })
    expect(nik.value).toBe('3303014101950006')
    fireEvent.change(nik, { target: { value: '33030141019500069999' } })
    expect(nik.value).toBe('3303014101950006')
    fireEvent.change(bpjs, { target: { value: '0001 2345 6789 6' } })
    expect(bpjs.value).toBe('0001234567896')
    fireEvent.change(bpjs, { target: { value: 'abc' } })
    expect(bpjs.value).toBe('')
  })
})

describe('Pendaftaran: kehadiran dokter real-time (F46, Chat 9)', () => {
  beforeEach(() => {
    api.get.mockReset()
    for (const key of Object.keys(socket.handlers)) delete socket.handlers[key]
  })

  const pilihan = (kode) => document.querySelector(`#dokter-pemeriksa option[value="${kode}"]`)

  it('dokter yang ditandai tidak hadir di perangkat lain langsung tidak bisa dipilih', async () => {
    dataServer({ rows: [tiket('A-001')] })
    buka()
    await waitFor(() => expect(pilihan('DOK-1')).toBeTruthy())
    expect(pilihan('DOK-1').disabled).toBe(false)
    jadwal = {
      UMUM: { ...dokterUmum, dokter: [{ ...dokterUmum.dokter[0], hadir: false }, dokterUmum.dokter[1]] },
    }
    await act(async () => socket.kirim('poli:status', { actionType: 'kehadiran', poli: { kode_poli: 'UMUM' } }))
    await waitFor(() => expect(pilihan('DOK-1').disabled).toBe(true))
  })

  it('dokter terpilih yang menjadi tidak hadir dikosongkan dengan keterangan kuning', async () => {
    dataServer({ rows: [tiket('A-001')] })
    buka()
    await waitFor(() => expect(pilihan('DOK-1')).toBeTruthy())
    fireEvent.change(document.querySelector('#dokter-pemeriksa'), { target: { value: 'DOK-1' } })
    expect(document.querySelector('#dokter-pemeriksa').value).toBe('DOK-1')
    jadwal = {
      UMUM: { ...dokterUmum, dokter: [{ ...dokterUmum.dokter[0], hadir: false }, dokterUmum.dokter[1]] },
    }
    await act(async () => socket.kirim('poli:status', { actionType: 'kehadiran', poli: { kode_poli: 'UMUM' } }))
    const peringatan = await screen.findByTestId('peringatan-dokter')
    expect(peringatan.textContent).toContain('dr. Rahmat Hidayat baru saja ditandai tidak hadir')
    expect(peringatan.className).toContain('amber')
    expect(document.querySelector('#dokter-pemeriksa').value).toBe('')
    // Petugas memilih lagi → keterangan hilang.
    fireEvent.change(document.querySelector('#dokter-pemeriksa'), { target: { value: '' } })
    expect(screen.queryByTestId('peringatan-dokter')).toBeNull()
  })

  it('siaran poli lain tidak memuat ulang dokter poli tiket ini', async () => {
    dataServer({ rows: [tiket('A-001')] })
    buka()
    await waitFor(() => expect(pilihan('DOK-1')).toBeTruthy())
    const muatDokter = () => api.get.mock.calls.filter(([url]) => url.includes('dokter-hari-ini')).length
    const sebelum = muatDokter()
    await act(async () => socket.kirim('poli:status', { actionType: 'kehadiran', poli: { kode_poli: 'ANAK' } }))
    expect(muatDokter()).toBe(sebelum)
    await act(async () => socket.kirim('poli:status', { actionType: 'jadwal', poli: { kode_poli: 'UMUM' } }))
    expect(muatDokter()).toBe(sebelum + 1)
  })
})

describe('Pendaftaran: label isian terhubung (F42, pembaca layar)', () => {
  it('setiap isian identitas pasien baru bisa ditemukan lewat labelnya', async () => {
    dataServer({ rows: [tiket('A001')] })
    buka()
    await waitFor(() => expect(tombolSimpan().disabled).toBe(false))
    fireEvent.click(screen.getByRole('tab', { name: /Pasien Baru/ }))
    for (const label of [/^Nama Lengkap Pasien/, /^NIK \(16 Digit KTP\)/, /^No\. Kartu BPJS/, /^Tanggal Lahir/, /^Usia Saat Ini/, /^Nomor WhatsApp/, /^Alamat Tempat Tinggal/]) {
      expect(screen.getByLabelText(label)).toBeTruthy()
    }
  })
})
