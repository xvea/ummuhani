import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PesanSementara, { LAMA_ANIMASI_KELUAR } from '@/components/PesanSementara'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PesanSementara', () => {
  it('muncul dengan animasi masuk', () => {
    render(<PesanSementara onTutup={() => {}}>Halo</PesanSementara>)
    expect(screen.getByRole('status').className).toContain('animate-pesan-masuk')
  })

  it('setelah durasi habis memainkan animasi keluar, lalu memanggil onTutup', () => {
    const onTutup = vi.fn()
    render(
      <PesanSementara durasi={6000} onTutup={onTutup}>
        Halo
      </PesanSementara>
    )

    act(() => vi.advanceTimersByTime(5999))
    expect(screen.getByRole('status').className).toContain('animate-pesan-masuk')
    expect(onTutup).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByRole('status').className).toContain('animate-pesan-keluar')
    expect(onTutup).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(LAMA_ANIMASI_KELUAR))
    expect(onTutup).toHaveBeenCalledTimes(1)
  })

  it('tombol tutup menghilangkan pesan lebih cepat dengan animasi yang sama', () => {
    const onTutup = vi.fn()
    render(
      <PesanSementara role="alert" durasi={6000} onTutup={onTutup}>
        {(tutup) => (
          <button type="button" onClick={tutup}>
            Tutup
          </button>
        )}
      </PesanSementara>
    )

    fireEvent.click(screen.getByText('Tutup'))
    expect(screen.getByRole('alert').className).toContain('animate-pesan-keluar')
    act(() => vi.advanceTimersByTime(LAMA_ANIMASI_KELUAR))
    expect(onTutup).toHaveBeenCalledTimes(1)
  })
})
