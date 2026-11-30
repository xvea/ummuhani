import { afterEach, describe, expect, it, vi } from 'vitest'

const io = vi.hoisted(() => vi.fn(() => ({ fake: true })))
vi.mock('socket.io-client', () => ({ io }))

function buatSocketPalsu({ connected = false } = {}) {
  const handlers = {}
  return {
    connected,
    handlers,
    emit: vi.fn(),
    on: vi.fn((event, handler) => {
      handlers[event] = handler
    }),
    off: vi.fn((event) => {
      delete handlers[event]
    }),
  }
}

describe('Koneksi Socket.io', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
    io.mockClear()
  })

  it('tanpa NEXT_PUBLIC_SOCKET_URL tersambung ke alamat halaman (lewat proxy /socket.io), bukan localhost', async () => {
    vi.stubEnv('NEXT_PUBLIC_SOCKET_URL', '')
    const { createKioskSocket } = await import('@/lib/socket')
    createKioskSocket()
    expect(io).toHaveBeenCalledWith({ withCredentials: true })
    expect(JSON.stringify(io.mock.calls)).not.toContain('localhost')
  })

  it('NEXT_PUBLIC_SOCKET_URL tetap bisa dipakai bila Backend berada di alamat lain', async () => {
    vi.stubEnv('NEXT_PUBLIC_SOCKET_URL', 'http://192.168.1.10:3001')
    const { createKioskSocket } = await import('@/lib/socket')
    createKioskSocket()
    expect(io).toHaveBeenCalledWith('http://192.168.1.10:3001', { withCredentials: true })
  })

  it('bergabung ulang ke ruang dan memuat ulang data setiap kali tersambung lagi', async () => {
    const { gabungRuang } = await import('@/lib/socket')
    const socket = buatSocketPalsu()
    const muatUlang = vi.fn()
    const lepas = gabungRuang(socket, 'join:kiosk', muatUlang)

    expect(socket.emit).not.toHaveBeenCalled()
    socket.handlers.connect()
    socket.handlers.connect() // tersambung lagi setelah Wi-Fi putus
    expect(socket.emit).toHaveBeenCalledTimes(2)
    expect(socket.emit).toHaveBeenCalledWith('join:kiosk')
    expect(muatUlang).toHaveBeenCalledTimes(2)

    lepas()
    expect(socket.off).toHaveBeenCalledWith('connect', expect.any(Function))
  })

  it('halaman petugas (tanpa nama ruang) hanya memuat ulang data saat tersambung lagi', async () => {
    const { gabungRuang } = await import('@/lib/socket')
    const socket = buatSocketPalsu()
    const muatUlang = vi.fn()
    gabungRuang(socket, null, muatUlang)
    socket.handlers.connect()
    expect(socket.emit).not.toHaveBeenCalled()
    expect(muatUlang).toHaveBeenCalledTimes(1)
  })

  it('langsung bergabung bila socket sudah tersambung', async () => {
    const { gabungRuang } = await import('@/lib/socket')
    const socket = buatSocketPalsu({ connected: true })
    gabungRuang(socket, 'join:display')
    expect(socket.emit).toHaveBeenCalledWith('join:display')
  })
})
