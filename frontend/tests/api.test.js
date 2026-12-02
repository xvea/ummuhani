import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api, { sesiBerakhir, tanganiSesiBerakhir } from '@/lib/api'

describe('Modul API', () => {
  it('memakai alamat relatif /api agar bisa dibuka dari perangkat lain di jaringan RS', () => {
    expect(api.defaults.baseURL).toBe('/api')
  })

  it('mengirim cookie sesi dan membatasi waktu tunggu permintaan', () => {
    expect(api.defaults.withCredentials).toBe(true)
    expect(api.defaults.timeout).toBe(10000)
  })
})

describe('Sesi berakhir di dashboard', () => {
  const assign = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('location', { pathname: '/dashboard/petugas', assign })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('respons 401 di halaman dashboard mengarahkan ke login dengan keterangan', async () => {
    const error = { response: { status: 401 }, config: { url: '/antrian/panggil' } }
    await expect(tanganiSesiBerakhir(error)).rejects.toBe(error)
    expect(assign).toHaveBeenCalledWith('/login?sesi=berakhir')
  })

  it('401 dari permintaan login tidak mengalihkan halaman', async () => {
    const error = { response: { status: 401 }, config: { url: '/auth/login' } }
    await expect(tanganiSesiBerakhir(error)).rejects.toBe(error)
    expect(assign).not.toHaveBeenCalled()
  })

  it('error selain 401 tidak mengalihkan halaman', async () => {
    const error = { response: { status: 500 }, config: { url: '/antrian/panggil' } }
    await expect(tanganiSesiBerakhir(error)).rejects.toBe(error)
    expect(assign).not.toHaveBeenCalled()
  })

  it('halaman publik seperti Kiosk tidak dialihkan ke login', async () => {
    vi.stubGlobal('location', { pathname: '/kiosk', assign })
    const error = { response: { status: 401 }, config: { url: '/antrian' } }
    await expect(tanganiSesiBerakhir(error)).rejects.toBe(error)
    expect(assign).not.toHaveBeenCalled()
  })

  it('pengalih sesi terpasang di modul API', () => {
    expect(api.interceptors.response.handlers.some((h) => h?.rejected === tanganiSesiBerakhir)).toBe(true)
  })

  it('sesiBerakhir() mengenali 401 di dashboard agar halaman tidak menulis error merah saat dialihkan ke login', () => {
    expect(sesiBerakhir({ response: { status: 401 }, config: { url: '/antrian' } })).toBe(true)
    expect(sesiBerakhir({ response: { status: 500 }, config: { url: '/antrian' } })).toBe(false)
    expect(sesiBerakhir({ response: { status: 401 }, config: { url: '/auth/login' } })).toBe(false)
    expect(sesiBerakhir(new Error('Network Error'))).toBe(false)
  })
})
