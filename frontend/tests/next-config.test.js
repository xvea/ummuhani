import { describe, expect, it } from 'vitest'
import nextConfig from '../next.config.mjs'

describe('Pengaturan Next.js', () => {
  it('meneruskan /api dan /socket.io ke Backend', async () => {
    const rules = await nextConfig.rewrites()
    expect(rules).toEqual([
      { source: '/api/:path*', destination: 'http://localhost:3001/api/:path*' },
      { source: '/socket.io/', destination: 'http://localhost:3001/socket.io/' },
      { source: '/socket.io/:path+', destination: 'http://localhost:3001/socket.io/:path+' },
    ])
  })

  it('halaman utama diarahkan ke halaman login (sementara, bukan permanen)', async () => {
    const rules = await nextConfig.redirects()
    expect(rules).toEqual([{ source: '/', destination: '/login', permanent: false }])
  })

  it('tidak mengalihkan alamat berakhiran garis miring (dibutuhkan Socket.io)', () => {
    expect(nextConfig.skipTrailingSlashRedirect).toBe(true)
  })
})
