import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'
import { formatLoket, MENU, menuAktif } from '@/components/dashboard/menu'
import PanelLoketPage from '@/app/dashboard/petugas/page'
import PendaftaranPasienPage from '@/app/dashboard/petugas/pendaftaran/page'
import ManajemenAntrianPage from '@/app/dashboard/petugas/antrian/page'
import JadwalDokterPage from '@/app/dashboard/petugas/jadwal-dokter/page'

let pathname = '/dashboard/petugas'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => pathname,
}))

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))
vi.mock('@/lib/socket', () => ({
  createKioskSocket: () => ({
    emit: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    disconnect: vi.fn(),
  }),
  gabungRuang: () => () => {},
}))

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
    render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)
    for (const label of ['Dashboard (Panel Loket)', 'Pendaftaran Pasien', 'Manajemen Antrian', 'Jadwal Dokter']) {
      expect(screen.getByText(label)).toBeTruthy()
    }
    expect(screen.queryByText('Manajemen Pegawai')).toBeNull()
  })

  it('menampilkan nama petugas dan nomor loket dari sesi', async () => {
    sesi(petugas)
    render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)
    await waitFor(() => expect(screen.getByText('Siti Aminah')).toBeTruthy())
    expect(screen.getAllByText(/Loket 01/).length).toBeGreaterThan(0)
    expect(api.get).toHaveBeenCalledWith('/auth/me')
  })

  it('menandai menu yang sedang dibuka', () => {
    sesi(petugas)
    render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)
    expect(screen.getByText('Dashboard (Panel Loket)').closest('a').getAttribute('aria-current')).toBe('page')
  })

  it('garis penanda menu aktif pindah ke menu baru dan isi halaman beranimasi saat pindah menu', () => {
    sesi(petugas)
    const animate = vi.fn()
    HTMLElement.prototype.animate = animate
    const { container, rerender } = render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)
    const penanda = container.querySelector('nav[aria-label="Menu dashboard"] > span[aria-hidden="true"]')
    expect(penanda.style.opacity).toBe('1')

    pathname = '/dashboard/petugas/antrian'
    rerender(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)

    expect(screen.getByText('Manajemen Antrian').closest('a').getAttribute('aria-current')).toBe('page')
    expect(penanda.style.opacity).toBe('1')
    expect(animate).toHaveBeenCalledTimes(2)
    delete HTMLElement.prototype.animate
  })

  it('garis penanda disembunyikan bila halaman tidak cocok dengan menu mana pun', () => {
    pathname = '/dashboard/petugas-lain'
    sesi(petugas)
    const { container } = render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)
    const penanda = container.querySelector('nav[aria-label="Menu dashboard"] > span[aria-hidden="true"]')
    expect(penanda.style.opacity).toBe('0')
  })

  it('semua menu Admin sudah bisa dibuka (halaman Chat 10–11 selesai)', () => {
    pathname = '/dashboard/admin'
    sesi(admin)
    render(<KerangkaDashboard role="admin">isi</KerangkaDashboard>)
    for (const label of ['Dashboard', 'Rekap Antrian', 'Manajemen Poli', 'Manajemen Pegawai']) {
      expect(screen.getByText(label).closest('a')).toBeTruthy()
    }
    expect(document.querySelector('[aria-disabled="true"]')).toBeNull()
  })

  it('menampilkan isi halaman dan data pengguna untuk halaman di dalamnya', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
      return Promise.resolve({ data: { success: true, data: [] } })
    })
    render(
      <KerangkaDashboard role="petugas">
        <PanelLoketPage />
      </KerangkaDashboard>
    )
    expect(screen.getByText('Dashboard Panel Loket')).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/Selamat bertugas, Siti Aminah/)).toBeTruthy())
  })

  it('halaman Pendaftaran Pasien dapat mencari pasien berdasarkan No. RM', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
      // Pencarian hanya terbuka bila loket ini sedang melayani tiket (F45).
      if (url === '/antrian?status=called') {
        const a001 = { tiketreg: 'A001', kodebooking: 'K-A001', poli: 'UMUM', status_pendaftaran: 'called', loket: 1 }
        return Promise.resolve({ data: { success: true, data: [a001] } })
      }
      if (url === '/pasien') {
        return Promise.resolve({ data: { success: true, data: { pasien: [{ norm: '000001', nama: 'Budi Santoso' }], lebih: false } } })
      }
      return Promise.resolve({ data: { success: true, data: [] } })
    })

    render(
      <KerangkaDashboard role="petugas">
        <PendaftaranPasienPage />
      </KerangkaDashboard>
    )

    const input = screen.getByPlaceholderText(/Cari No\. RM, NIK/i)
    await waitFor(() => expect(input.closest('fieldset').disabled).toBe(false))
    fireEvent.change(input, { target: { value: '000001' } })
    fireEvent.click(screen.getByText('Cari Pasien'))

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/pasien', { params: { cari: '000001' } })
      expect(screen.getByText('Budi Santoso')).toBeTruthy()
    })
  })
})

describe('Panel Loket (Chat 6: U9–U12, F29, Keputusan 19)', () => {
  const selesai = (tiket, mulai, akhir) => ({
    tiketreg: tiket,
    poli: 'UMUM',
    status_pendaftaran: 'done',
    task: { task2: mulai, task3: akhir },
  })

  function dataLoket(antrian) {
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: { success: true, data: url === '/auth/me' ? petugas : antrian } })
    )
  }

  it('tidak ada kotak atau tulisan sistem luar (BPJS/SEP/V-Claim)', async () => {
    dataLoket([])
    const { container } = render(<PanelLoketPage />)
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/antrian'))
    expect(container.textContent).not.toMatch(/SEP|V-Claim|VClaim|Sinkronisasi Data BPJS/)
  })

  it('kartu Menunggu dan Dilewati memakai warna berbeda (kuning vs merah)', async () => {
    dataLoket([])
    const { container } = render(<PanelLoketPage />)
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/antrian'))
    const menunggu = container.querySelector('[data-kartu="MENUNGGU ANTRIAN"]')
    const dilewati = container.querySelector('[data-kartu="DILEWATI / BATAL"]')
    expect(menunggu.className).toContain('timbul-amber')
    expect(dilewati.className).toContain('timbul-merah')
  })

  it('Rata Pelayanan dihitung dari data nyata dan sesuai target ditandai biru', async () => {
    dataLoket([selesai('A-001', '2026-11-29T02:00:00.000Z', '2026-11-29T02:03:00.000Z')])
    const { container } = render(<PanelLoketPage />)
    await waitFor(() => expect(screen.getByText('03:00')).toBeTruthy())
    const kartu = container.querySelector('[data-kartu="RATA PELAYANAN"]')
    expect(kartu.dataset.target).toBe('sesuai-target')
    expect(kartu.textContent).toContain('Sesuai target < 05:00')
  })

  it('Rata Pelayanan yang melewati target 05:00 berubah merah dengan keterangan', async () => {
    dataLoket([selesai('A-001', '2026-11-29T02:00:00.000Z', '2026-11-29T02:07:30.000Z')])
    const { container } = render(<PanelLoketPage />)
    await waitFor(() => expect(screen.getByText('07:30')).toBeTruthy())
    const kartu = container.querySelector('[data-kartu="RATA PELAYANAN"]')
    expect(kartu.dataset.target).toBe('melewati-target')
    expect(kartu.className).toContain('timbul-merah')
    expect(kartu.textContent).toContain('Melewati target 05:00')
  })
})

describe('Panel Loket: status loket, Cetak Rekap, dan Lihat Seluruh Pasien', () => {
  const tiket = (tiketreg, status, extra = {}) => ({
    tiketreg,
    poli: 'UMUM',
    poliRef: { poli: 'Poli Umum' },
    jenisantrian: 'BPJS',
    status_pendaftaran: status,
    jamdatang: '08:00:00',
    ...extra,
  })

  function dataLoket(antrian) {
    api.get.mockImplementation((url) =>
      Promise.resolve({ data: { success: true, data: url === '/auth/me' ? petugas : antrian } })
    )
  }

  it('tanpa pasien dilayani tampil keterangan status (bukan peringatan merah) beserta jumlah yang menunggu', async () => {
    dataLoket([tiket('A-001', 'waiting'), tiket('A-002', 'waiting')])
    const { container } = render(<PanelLoketPage />)
    await waitFor(() => expect(screen.getByText(/Loket siap memanggil · 2 pasien menunggu/)).toBeTruthy())
    expect(container.textContent).not.toMatch(/Peringatan|Perhatian: Antrian Belum Dipanggil/)
    expect(container.querySelector('[data-status-loket="siap-panggil"]').className).toContain('timbul-amber')
  })

  it('antrean kosong ditampilkan sebagai keterangan netral', async () => {
    dataLoket([tiket('A-001', 'done')])
    const { container } = render(<PanelLoketPage />)
    await waitFor(() => expect(screen.getByText('Belum ada pasien menunggu')).toBeTruthy())
    expect(container.querySelector('[data-status-loket="kosong"]').className).toContain('timbul-abu')
  })

  it('kartu Dilewati / Batal memisahkan nomor yang bisa dipanggil kembali dan yang Batal (Keputusan 21)', async () => {
    dataLoket([tiket('A-001', 'skipped', { jumlah_lewati: 1 }), tiket('A-002', 'cancelled', { jumlah_lewati: 2 }), tiket('A-003', 'skipped')])
    const { container } = render(<PanelLoketPage />)
    await waitFor(() => expect(container.querySelector('[data-kartu="DILEWATI / BATAL"]').textContent).toContain('3'))
    expect(container.querySelector('[data-kartu="DILEWATI / BATAL"]').textContent).toContain('2 bisa dipanggil kembali · 1 batal')
  })

  it('Lihat Seluruh Pasien membuka halaman Manajemen Antrian', async () => {
    dataLoket([tiket('A-001', 'waiting')])
    render(<PanelLoketPage />)
    const tautan = await screen.findByRole('link', { name: /Lihat Seluruh 1 Pasien/ })
    expect(tautan.getAttribute('href')).toBe('/dashboard/petugas/antrian')
  })

  it('Cetak Rekap Antrian mencetak lembar rekap A4 saja, berisi ringkasan dan semua nomor', async () => {
    dataLoket([
      tiket('A-002', 'done', { jamdatang: '08:10:00', task: { task2: '2026-11-29T01:20:00.000Z', task3: '2026-11-29T01:24:30.000Z' } }),
      tiket('A-001', 'skipped', { jamdatang: '08:00:00', waktu_dipanggil: '2026-11-29T01:15:00.000Z' }),
      tiket('A-003', 'waiting', { jamdatang: '08:20:00' }),
    ])
    const isiSaatCetak = []
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      const lembar = document.body.querySelector('[data-testid="rekap-antrian"]')
      isiSaatCetak.push({
        diBody: lembar?.parentElement === document.body,
        kelas: lembar?.className || '',
        baris: [...(lembar?.querySelectorAll('tbody tr') || [])].map((tr) => tr.textContent),
        teks: lembar?.textContent || '',
      })
    })
    render(
      <KerangkaDashboard role="petugas">
        <PanelLoketPage />
      </KerangkaDashboard>
    )
    await screen.findByText(/Selamat bertugas, Siti Aminah/)
    fireEvent.click(await screen.findByRole('button', { name: 'Cetak Rekap Antrian' }))
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    const [cetak] = isiSaatCetak
    expect(cetak.diBody).toBe(true)
    expect(cetak.kelas).toContain('lembar-cetak')
    expect(cetak.teks).toMatch(/Rekap Antrian Pendaftaran Hari Ini/)
    expect(cetak.teks).toMatch(/Petugas: Siti Aminah/)
    // urut menurut jam ambil tiket; lama layanan dari dipanggil sampai selesai
    const isi = cetak.baris.slice(1)
    expect(isi[0]).toMatch(/A-001.*Dilewati.*08:00.*08:15/)
    expect(isi[1]).toMatch(/A-002.*Selesai.*08:10.*08:20.*08:24.*04:30/)
    expect(isi[2]).toMatch(/A-003.*Menunggu/)
    fireEvent(window, new Event('afterprint'))
    await waitFor(() => expect(document.body.querySelector('[data-testid="rekap-antrian"]')).toBeNull())
    print.mockRestore()
  })
})

describe('Sesi berakhir di halaman Petugas', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('Panel Loket tidak menulis error merah saat sesi berakhir (401), tetapi tetap menulis error lain', async () => {
    vi.stubGlobal('location', { ...window.location, pathname: '/dashboard/petugas', assign: vi.fn() })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    api.get.mockImplementation((url) =>
      url === '/auth/me'
        ? Promise.resolve({ data: { success: true, data: petugas } })
        : Promise.reject({ response: { status: 401 }, config: { url } })
    )
    const { unmount } = render(<PanelLoketPage />)
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/antrian'))
    await new Promise((r) => setTimeout(r, 0))
    expect(error.mock.calls.some(([pesan]) => String(pesan).includes('Gagal memuat daftar antrian loket'))).toBe(false)
    unmount()

    api.get.mockImplementation((url) =>
      url === '/auth/me'
        ? Promise.resolve({ data: { success: true, data: petugas } })
        : Promise.reject({ response: { status: 500 }, config: { url } })
    )
    render(<PanelLoketPage />)
    await waitFor(() =>
      expect(error.mock.calls.some(([pesan]) => String(pesan).includes('Gagal memuat daftar antrian loket'))).toBe(true)
    )
  })
})

describe('Kerangka dashboard Admin', () => {
  it('menampilkan menu admin sesuai Figma tanpa label loket', async () => {
    pathname = '/dashboard/admin'
    sesi(admin)
    render(<KerangkaDashboard role="admin">isi</KerangkaDashboard>)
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
    render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)

    fireEvent.click(screen.getByText('Keluar Sistem'))

    await waitFor(() => expect(pindah).toHaveBeenCalledWith('/login'))
    expect(api.post).toHaveBeenCalledWith('/auth/logout')
  })

  it('tetap kembali ke login walaupun permintaan logout gagal', async () => {
    sesi(petugas)
    api.post.mockRejectedValue(new Error('Network Error'))
    render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)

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

describe('Tampilan Pendaftaran Pasien (Chat 6)', () => {
  // Loket 01 sedang melayani A001 (Poli Umum); formulir hanya terbuka untuk tiket milik loket ini (F45).
  const tiketA001 = {
    tiketreg: 'A001',
    kodebooking: '20261202A001',
    tanggalberobat: '2026-12-02T00:00:00.000Z',
    poli: 'UMUM',
    poliRef: { kode_poli: 'UMUM', poli: 'Poli Umum', lokasi: 'Lantai 1' },
    jenisantrian: 'BPJS',
    status_pendaftaran: 'called',
    loket: 1,
    petugas: 'siti.loket1',
  }

  function apiPendaftaran() {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
      if (url === '/antrian?status=called') return Promise.resolve({ data: { success: true, data: [tiketA001] } })
      if (url === '/poli/UMUM/dokter-hari-ini') {
        return Promise.resolve({ data: { success: true, data: { kode_poli: 'UMUM', dokter: [] } } })
      }
      return Promise.resolve({ data: { success: true, data: [] } })
    })
  }

  function tampilkan() {
    apiPendaftaran()
    return render(
      <KerangkaDashboard role="petugas">
        <PendaftaranPasienPage />
      </KerangkaDashboard>
    )
  }

  it('tidak menampilkan tulisan sistem luar (SEP, Bridging, VClaim, Dukcapil, SatuSehat, PCare)', async () => {
    const { container } = tampilkan()
    await waitFor(() => expect(screen.getByText(/Selamat bertugas|Pendaftaran Pasien & Validasi Berkas/)).toBeTruthy())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Simpan Saja' }).disabled).toBe(false))
    for (const mode of ['Pasien Lama', 'Pasien Baru']) {
      fireEvent.click(screen.getByRole('tab', { name: new RegExp(mode) }))
      const teks = container.textContent
      for (const kata of [/\bSEP\b/, /Bridg/i, /VClaim/i, /Dukcapil/i, /SatuSehat/i, /PCare/i, /SIMRS/i]) {
        expect(teks).not.toMatch(kata)
      }
    }
    expect(screen.getByRole('button', { name: /Simpan & Cetak Bukti Pendaftaran/ })).toBeTruthy()
  })

  it('tab Pasien Lama menampilkan kotak cari, tab Pasien Baru menampilkan formulir registrasi dengan No. RM otomatis', async () => {
    tampilkan()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Simpan Saja' }).disabled).toBe(false))
    const tabLama = screen.getByRole('tab', { name: /Pasien Lama/ })
    const tabBaru = screen.getByRole('tab', { name: /Pasien Baru/ })
    expect(tabLama.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByPlaceholderText(/Cari No\. RM, NIK/i)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Data Identitas Pasien Lama' })).toBeTruthy()

    fireEvent.click(tabBaru)
    expect(tabBaru.getAttribute('aria-selected')).toBe('true')
    expect(tabLama.getAttribute('aria-selected')).toBe('false')
    expect(screen.queryByPlaceholderText(/Cari No\. RM, NIK/i)).toBeNull()
    expect(screen.getByRole('heading', { name: 'Formulir Registrasi Pasien Baru' })).toBeTruthy()
    expect(screen.getByText('Dibuat otomatis saat disimpan')).toBeTruthy()
    // warna tab aktif berbeda: hijau untuk Pasien Lama, biru untuk Pasien Baru
    expect(tabBaru.className).toContain('bg-[#005A8A]')
    fireEvent.click(tabLama)
    expect(tabLama.className).toContain('bg-[#0D631B]')
  })

  it('footer menjelaskan tiket yang sedang dilayani, loket, dan nama petugas (U16)', async () => {
    tampilkan()
    await waitFor(() => {
      const label = screen.getAllByText('Tiket yang sedang dilayani:')
      expect(label.length).toBeGreaterThan(0)
      const footer = label.at(-1).closest('p')
      expect(footer.textContent).toMatch(/Loket 01/)
      expect(footer.textContent).toMatch(/Petugas: Siti Aminah/)
    })
  })

  it('Simpan & Cetak dengan isian belum lengkap tidak mencetak apa pun', async () => {
    apiPendaftaran()
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})
    render(
      <KerangkaDashboard role="petugas">
        <PendaftaranPasienPage />
      </KerangkaDashboard>
    )
    await waitFor(() => expect(screen.getByRole('button', { name: 'Simpan Saja' }).disabled).toBe(false))

    // Pasien Lama belum dicari: tidak dikirim dan tidak dicetak. Cetak dengan data lengkap: tests/pendaftaran.test.jsx.
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Cetak Bukti Pendaftaran/ }))
    expect(screen.getByRole('alert').textContent).toMatch(/Cari pasien lama/)
    expect(print).not.toHaveBeenCalled()
    expect(api.put).not.toHaveBeenCalled()
    expect(api.post).not.toHaveBeenCalled()
    print.mockRestore()
  })
})

describe('Tampilan Manajemen Antrian & Jadwal Dokter (Chat 6)', () => {
  const antrian = (tiketreg, status) => ({
    tiketreg,
    noindex: tiketreg,
    poli: 'UMUM',
    poliRef: { poli: 'Poli Umum', lokasi: 'Lantai 1' },
    jenisantrian: 'BPJS',
    status_pendaftaran: status,
    jamdatang: '08:00:00',
    tanggalperiksa: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }),
  })

  function apiDaftar() {
    api.get.mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: petugas } })
      if (url === '/poli') {
        return Promise.resolve({
          data: { success: true, data: [{ kode_poli: 'UMUM', poli: 'Poli Umum', aktifonline: 1, kuota: 40 }] },
        })
      }
      if (String(url).startsWith('/antrian/display')) return Promise.resolve({ data: { success: true, data: { polies: [] } } })
      if (String(url).startsWith('/antrian')) {
        return Promise.resolve({ data: { success: true, data: [antrian('A-001', 'waiting'), antrian('A-002', 'done')] } })
      }
      if (url === '/dokter') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              tanggal: '2026-12-02',
              hari: 3,
              poli: [{ kode_poli: 'UMUM', poli: 'Poli Umum', buka: true, kuota_hari_ini: 40, jumlah_tiket: 2, sisa_kuota: 38 }],
              dokter: [
                {
                  kodedokter: 'DOK-001',
                  namadokter: 'dr. Rahmat',
                  spesialisasi: 'Dokter Umum',
                  kode_poli: 'UMUM',
                  poli: 'Poli Umum',
                  aktif: true,
                  hadir: true,
                  praktik_hari_ini: true,
                  jadwal: [{ id: 1, hari: 3, jam_mulai: '08:00', jam_selesai: '14:00', kuota: 40 }],
                },
              ],
            },
          },
        })
      }
      return Promise.resolve({ data: { success: true, data: [] } })
    })
  }

  const KATA_LUAR = [/real-?time/i, /SIMRS/i, /LIVE SERVER/i, /Bridg/i, /VClaim/i, /SatuSehat/i, /\bSEP\b/]

  it('Manajemen Antrian: subjudul baru, tanpa tulisan sistem luar, baris tabel bergaris, kartu statistik timbul', async () => {
    pathname = '/dashboard/petugas/antrian'
    apiDaftar()
    const { container } = render(
      <KerangkaDashboard role="petugas">
        <ManajemenAntrianPage />
      </KerangkaDashboard>
    )
    await waitFor(() => expect(screen.getAllByText('A-001').length).toBeGreaterThan(0))
    expect(screen.getByText('Monitoring dan pengelolaan antrian pendaftaran serta poli')).toBeTruthy()
    for (const kata of KATA_LUAR) expect(container.textContent).not.toMatch(kata)
    const baris = container.querySelectorAll('tbody tr')
    expect(baris.length).toBeGreaterThan(0)
    baris.forEach((tr) => expect(tr.className).toContain('baris-rs'))
    expect(container.querySelector('[data-kartu="MENUNGGU ANTRIAN"]').className).toContain('timbul-amber')
  })

  it('Jadwal Dokter: tanpa tulisan real-time atau sistem luar dan baris tabel bergaris', async () => {
    pathname = '/dashboard/petugas/jadwal-dokter'
    apiDaftar()
    const { container } = render(
      <KerangkaDashboard role="petugas">
        <JadwalDokterPage />
      </KerangkaDashboard>
    )
    await waitFor(() => expect(screen.getAllByText('Poli Umum').length).toBeGreaterThan(0))
    expect(screen.getByText('Status kehadiran dokter, jam praktik, dan kuota pasien hari ini')).toBeTruthy()
    for (const kata of KATA_LUAR) expect(container.textContent).not.toMatch(kata)
    container.querySelectorAll('tbody tr').forEach((tr) => expect(tr.className).toContain('baris-rs'))
  })
})

