import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'
import { gantiTema, KUNCI_TEMA, muatTemaTersimpan, SKRIP_TEMA_AWAL, temaSekarang } from '@/lib/tema'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/dashboard/petugas',
}))
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal()),
  default: { get: vi.fn(), post: vi.fn() },
}))

const petugas = { login: 'siti.loket1', namalengkap: 'Siti Aminah', grupuser: 'petugas', loket: 1 }

beforeEach(() => {
  window.localStorage.clear()
  delete document.documentElement.dataset.tema
  delete document.startViewTransition
  api.get.mockResolvedValue({ data: { success: true, data: petugas } })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Tema dashboard: penyimpanan dan bawaan', () => {
  it('bawaan selalu Terang walaupun Windows/komputer memakai mode gelap', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    muatTemaTersimpan()
    expect(temaSekarang()).toBe('terang')
    expect(document.documentElement.dataset.tema).toBe('terang')
  })

  it('tema yang dipilih disimpan di komputer ini dan dipakai lagi saat dashboard dibuka', () => {
    muatTemaTersimpan()
    gantiTema()
    expect(temaSekarang()).toBe('gelap')
    expect(window.localStorage.getItem(KUNCI_TEMA)).toBe('gelap')

    delete document.documentElement.dataset.tema
    muatTemaTersimpan()
    expect(temaSekarang()).toBe('gelap')

    gantiTema()
    expect(window.localStorage.getItem(KUNCI_TEMA)).toBe('terang')
  })

  it('isi penyimpanan yang tidak dikenal dianggap Terang', () => {
    window.localStorage.setItem(KUNCI_TEMA, 'ungu')
    muatTemaTersimpan()
    expect(temaSekarang()).toBe('terang')
  })

  it('skrip awal memasang tema tersimpan sebelum halaman tampil (tanpa kedipan terang)', () => {
    window.localStorage.setItem(KUNCI_TEMA, 'gelap')
    window.history.pushState({}, '', '/dashboard/petugas')
    new Function(SKRIP_TEMA_AWAL)()
    expect(document.documentElement.dataset.tema).toBe('gelap')
  })

  it('skrip awal tidak menandai halaman Kiosk/Display (tema hanya untuk dashboard)', () => {
    window.localStorage.setItem(KUNCI_TEMA, 'gelap')
    window.history.pushState({}, '', '/kiosk')
    new Function(SKRIP_TEMA_AWAL)()
    expect(document.documentElement.dataset.tema).toBeUndefined()
    window.history.pushState({}, '', '/')
  })

  it('skrip tema dipasang di <head> root layout, bukan <script> di layout dashboard yang dibuat ulang saat pindah halaman', () => {
    const fs = require('node:fs')
    const path = require('node:path')
    const layoutRoot = fs.readFileSync(path.resolve(__dirname, '../src/app/layout.js'), 'utf8')
    expect(layoutRoot).toMatch(/<head>[\s\S]*<script dangerouslySetInnerHTML=\{\{ __html: SKRIP_TEMA_AWAL \}\} \/>[\s\S]*<\/head>/)
    for (const role of ['petugas', 'admin']) {
      const layout = fs.readFileSync(path.resolve(__dirname, `../src/app/dashboard/${role}/layout.jsx`), 'utf8')
      expect(layout).not.toMatch(/<script/)
    }
  })
})

describe('Tema dashboard: animasi menyebar dari sakelar', () => {
  it('memakai View Transition dengan lingkaran yang membesar dari titik sakelar sampai menutupi layar', async () => {
    const animate = vi.fn()
    document.documentElement.animate = animate
    let siap
    document.startViewTransition = vi.fn((ubah) => {
      ubah()
      return { ready: new Promise((resolve) => (siap = resolve)) }
    })
    window.matchMedia = vi.fn().mockReturnValue({ matches: false })

    muatTemaTersimpan()
    gantiTema({ x: 1846, y: 32 })
    expect(document.startViewTransition).toHaveBeenCalledTimes(1)
    expect(temaSekarang()).toBe('gelap')

    await act(async () => siap())
    const [keyframes, opsi] = animate.mock.calls[0]
    expect(keyframes.clipPath[0]).toBe('circle(0px at 1846px 32px)')
    expect(keyframes.clipPath[1]).toMatch(/^circle\(\d+(\.\d+)?px at 1846px 32px\)$/)
    expect(opsi.pseudoElement).toBe('::view-transition-new(root)')
    expect(opsi.duration).toBeGreaterThanOrEqual(400)
    expect(opsi.duration).toBeLessThanOrEqual(800)
  })

  it('pengguna dengan pengaturan "kurangi animasi" langsung berganti tanpa animasi', () => {
    document.startViewTransition = vi.fn()
    window.matchMedia = vi.fn().mockReturnValue({ matches: true })
    muatTemaTersimpan()
    gantiTema({ x: 10, y: 10 })
    expect(document.startViewTransition).not.toHaveBeenCalled()
    expect(temaSekarang()).toBe('gelap')
  })
})

describe('Sakelar tema di header dashboard', () => {
  it('sakelar matahari/bulan berada di pojok kanan header setelah tanggal dan mengganti tema', async () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: false })
    render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)

    const saklar = await screen.findByRole('button', { name: 'Ganti ke tema gelap' })
    const header = saklar.closest('header')
    expect(header.lastElementChild).toBe(saklar)
    expect(saklar.getAttribute('aria-pressed')).toBe('false')

    await act(async () => fireEvent.click(saklar))
    expect(temaSekarang()).toBe('gelap')
    expect(screen.getByRole('button', { name: 'Ganti ke tema terang' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('kerangka dashboard memakai kelas tema sehingga Kiosk dan Display tidak ikut berubah', () => {
    const { container } = render(<KerangkaDashboard role="petugas">isi</KerangkaDashboard>)
    expect(container.querySelector('.tema-dashboard')).toBeTruthy()
  })
})

describe('Isi halaman dashboard ikut tema Gelap', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const css = fs.readFileSync(path.resolve(__dirname, '../src/app/globals.css'), 'utf8')
  const blokGelap = css.slice(css.indexOf("html[data-tema='gelap'] .tema-dashboard {\n  --color-white"))

  function fileDashboard(folder) {
    return fs.readdirSync(folder, { withFileTypes: true }).flatMap((item) => {
      const lokasi = path.join(folder, item.name)
      if (item.isDirectory()) return fileDashboard(lokasi)
      return /\.(jsx|js)$/.test(item.name) ? [lokasi] : []
    })
  }

  it('palet warna Tailwind (white & slate) diganti versi gelap hanya di dalam .tema-dashboard', () => {
    expect(blokGelap).toMatch(/--color-white: #[0-9a-f]{6};/)
    expect(blokGelap).toMatch(/--color-slate-50: #[0-9a-f]{6};/)
    expect(blokGelap).toMatch(/--color-emerald-700: oklch\(/)
  })

  it('setiap warna hex tetap di halaman Petugas/Admin punya versi tema Gelap (tidak ada kotak putih yang tertinggal)', () => {
    const src = path.resolve(__dirname, '../src')
    const isi = [...fileDashboard(path.join(src, 'app/dashboard')), ...fileDashboard(path.join(src, 'components/dashboard'))]
      .map((file) => fs.readFileSync(file, 'utf8'))
      .join('\n')
    const kelasHex = [...new Set(isi.match(/(?:hover:)?(?:bg|text|from|via|to)-\[#[0-9A-Fa-f]{3,8}\](?:\/\d+)?/g) || [])]
    const tidakAda = kelasHex.filter((kelas) => {
      const escaped = kelas.replace(/[[\]#/:]/g, (c) => `\\${c}`)
      return !blokGelap.includes(escaped)
    })
    expect(tidakAda).toEqual([])
  })
})
