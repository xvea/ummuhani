// @vitest-environment node
import { NextRequest } from 'next/server'
import { getRedirectUrl, unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import nextConfig from '../next.config.mjs'
import { config, proxy } from '@/proxy'

// Proteksi halaman dashboard (FR-01, Activity Diagram #7): sesi diperiksa ke Backend lewat /api/auth/me.
const COOKIE = 'rs_queue_token'

function permintaan(path, token) {
  const headers = token ? { cookie: `${COOKIE}=${token}` } : {}
  return new NextRequest(`http://localhost:3000${path}`, { headers })
}

function backendMenjawab(status, user) {
  const fetchPalsu = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(status === 200 ? { success: true, data: user } : { success: false }), { status })
  )
  vi.stubGlobal('fetch', fetchPalsu)
  return fetchPalsu
}

const petugas = { login: 'siti.loket1', grupuser: 'petugas' }
const admin = { login: 'admin', grupuser: 'admin' }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Proxy: halaman yang diperiksa', () => {
  it('berjalan untuk dashboard dan login', () => {
    for (const url of ['/dashboard', '/dashboard/admin', '/dashboard/petugas/pendaftaran', '/login']) {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig, url }), url).toBe(true)
    }
  })

  it('tidak berjalan untuk Kiosk, Display, API, dan Socket.io', () => {
    for (const url of ['/kiosk', '/kiosk/daftar', '/display', '/api/poli', '/socket.io/', '/logo.svg']) {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig, url }), url).toBe(false)
    }
  })
})

describe('Proxy: proteksi dashboard', () => {
  it('tanpa cookie sesi diarahkan ke login tanpa memanggil Backend', async () => {
    const fetchPalsu = backendMenjawab(401)
    const res = await proxy(permintaan('/dashboard/admin'))
    expect(getRedirectUrl(res)).toBe('http://localhost:3000/login')
    expect(fetchPalsu).not.toHaveBeenCalled()
  })

  it('sesi kedaluwarsa diarahkan ke login dengan keterangan dan cookie lama dihapus', async () => {
    backendMenjawab(401)
    const res = await proxy(permintaan('/dashboard/petugas', 'token-lama'))
    expect(getRedirectUrl(res)).toBe('http://localhost:3000/login?sesi=berakhir')
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`${COOKIE}=;`))
  })

  it('meneruskan cookie sesi ke Backend untuk diperiksa', async () => {
    const fetchPalsu = backendMenjawab(200, petugas)
    await proxy(permintaan('/dashboard/petugas', 'token-valid'))
    const [url, opsi] = fetchPalsu.mock.calls[0]
    expect(url).toBe('http://localhost:3001/api/auth/me')
    expect(opsi.headers.cookie).toBe(`${COOKIE}=token-valid`)
  })

  it('petugas boleh membuka dashboard petugas', async () => {
    backendMenjawab(200, petugas)
    const res = await proxy(permintaan('/dashboard/petugas', 'token-valid'))
    expect(getRedirectUrl(res)).toBeNull()
  })

  it('admin boleh membuka dashboard admin', async () => {
    backendMenjawab(200, admin)
    const res = await proxy(permintaan('/dashboard/admin/poli', 'token-valid'))
    expect(getRedirectUrl(res)).toBeNull()
  })

  it('petugas yang membuka halaman admin diarahkan ke dashboard petugas', async () => {
    backendMenjawab(200, petugas)
    const res = await proxy(permintaan('/dashboard/admin', 'token-valid'))
    expect(getRedirectUrl(res)).toBe('http://localhost:3000/dashboard/petugas')
  })

  it('admin yang membuka halaman petugas diarahkan ke dashboard admin', async () => {
    backendMenjawab(200, admin)
    const res = await proxy(permintaan('/dashboard/petugas', 'token-valid'))
    expect(getRedirectUrl(res)).toBe('http://localhost:3000/dashboard/admin')
  })

  it('/dashboard diarahkan ke dashboard sesuai role', async () => {
    backendMenjawab(200, petugas)
    const res = await proxy(permintaan('/dashboard', 'token-valid'))
    expect(getRedirectUrl(res)).toBe('http://localhost:3000/dashboard/petugas')
  })

  it('Backend tidak bisa dihubungi → login dengan keterangan server terputus, cookie tidak dihapus', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    const res = await proxy(permintaan('/dashboard/petugas', 'token-valid'))
    expect(getRedirectUrl(res)).toBe('http://localhost:3000/login?server=terputus')
    expect(res.headers.get('set-cookie')).toBeNull()
  })
})

describe('Proxy: halaman login', () => {
  it('pengguna yang masih punya sesi aktif langsung masuk ke dashboard-nya', async () => {
    backendMenjawab(200, admin)
    const res = await proxy(permintaan('/login', 'token-valid'))
    expect(getRedirectUrl(res)).toBe('http://localhost:3000/dashboard/admin')
  })

  it('tanpa sesi tetap menampilkan halaman login', async () => {
    const fetchPalsu = backendMenjawab(401)
    const res = await proxy(permintaan('/login'))
    expect(getRedirectUrl(res)).toBeNull()
    expect(fetchPalsu).not.toHaveBeenCalled()
  })

  it('sesi yang sudah tidak berlaku tetap menampilkan login dan cookie lama dihapus', async () => {
    backendMenjawab(401)
    const res = await proxy(permintaan('/login?sesi=berakhir', 'token-lama'))
    expect(getRedirectUrl(res)).toBeNull()
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`${COOKIE}=;`))
  })
})
