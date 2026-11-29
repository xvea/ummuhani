import { act, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import DisplayPage from '@/app/display/page'
import api from '@/lib/api'

const handlers = {}
const mockSocket = {
  emit: vi.fn(),
  on: vi.fn((event, cb) => {
    handlers[event] = cb
  }),
  off: vi.fn(),
  disconnect: vi.fn(),
}

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('@/lib/socket', () => ({
  createKioskSocket: () => mockSocket,
}))

describe('Display TV Real-Time (/display)', () => {
  it('memuat data awal /antrian/display saat socket connect dan merender kartu poli terbuka', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          tanggal: '2026-11-29',
          polies: [
            {
              kode_poli: 'UMUM',
              poli: 'Poli Umum',
              aktifonline: 1,
              urutan: 1,
              lokasi: 'Lantai 1',
              currentQueue: { tiketreg: 'A-033', poli: 'UMUM', loket: 1 },
              totalMenunggu: 2,
            },
            {
              kode_poli: 'GIGI',
              poli: 'Poli Gigi',
              aktifonline: 0,
              urutan: 2,
              currentQueue: null,
              totalMenunggu: 0,
            },
          ],
        },
      },
    })

    render(<DisplayPage />)

    act(() => {
      handlers.connect?.()
    })

    await waitFor(() => {
      expect(mockSocket.emit).toHaveBeenCalledWith('join:display')
      expect(api.get).toHaveBeenCalledWith('/antrian/display')
      expect(screen.getByText('Poli Umum')).toBeTruthy()
      expect(screen.queryByText('Poli Gigi')).toBeNull()
      expect(screen.getAllByText('A-033').length).toBeGreaterThanOrEqual(1)
    })
  })

  it('memperbarui panggilan aktif secara real-time saat menerima event queue:update dan queue:tts', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          polies: [
            {
              kode_poli: 'UMUM',
              poli: 'Poli Umum',
              aktifonline: 1,
              urutan: 1,
              lokasi: 'Lantai 1',
              currentQueue: null,
              totalMenunggu: 1,
            },
          ],
        },
      },
    })

    render(<DisplayPage />)

    act(() => {
      handlers.connect?.()
    })

    await waitFor(() => expect(screen.getByText('Poli Umum')).toBeTruthy())

    act(() => {
      handlers['queue:update']?.({
        actionType: 'call',
        queue: { tiketreg: 'A-034', poli: 'UMUM', loket: 2, poliRef: { poli: 'Poli Umum', lokasi: 'Lantai 1' } },
      })
      handlers['queue:tts']?.({
        actionType: 'call',
        tiketreg: 'A-034',
        poli: 'UMUM',
        nama_poli: 'Poli Umum',
        loket: 2,
        text: 'Nomor antrian A-034, silakan menuju Poli Umum, loket 2',
      })
    })

    await waitFor(() => {
      expect(screen.getAllByText('A-034').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('PANGGILAN BARU')).toBeTruthy()
    })
  })
})
