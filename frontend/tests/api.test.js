import { describe, expect, it } from 'vitest'
import api from '@/lib/api'

describe('Modul API', () => {
  it('memakai alamat relatif /api agar bisa dibuka dari perangkat lain di jaringan RS', () => {
    expect(api.defaults.baseURL).toBe('/api')
  })

  it('mengirim cookie sesi dan membatasi waktu tunggu permintaan', () => {
    expect(api.defaults.withCredentials).toBe(true)
    expect(api.defaults.timeout).toBe(10000)
  })
})
