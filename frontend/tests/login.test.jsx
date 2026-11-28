import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import LoginPage from '@/app/login/page'

const push = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

function isiForm(username, password) {
  fireEvent.change(screen.getByPlaceholderText('Masukkan Username / NIP'), { target: { value: username } })
  fireEvent.change(screen.getByPlaceholderText('Masukkan Password'), { target: { value: password } })
  fireEvent.click(screen.getByText('Sign In'))
}

describe('Halaman Login (FR-01)', () => {
  it('menampilkan tab Petugas Loket dan Administrator', () => {
    render(<LoginPage />)
    expect(screen.getByText('Petugas Loket')).toBeTruthy()
    expect(screen.getByText('Administrator')).toBeTruthy()
  })

  it('kredensial salah menampilkan "Login Gagal" dan tetap di halaman login', async () => {
    api.post.mockRejectedValue({ response: { data: { success: false, message: 'Login Gagal' } } })
    render(<LoginPage />)

    isiForm('admin', 'salah')

    await waitFor(() => expect(screen.getByText('Login Gagal:')).toBeTruthy())
    expect(push).not.toHaveBeenCalled()
  })

  it('admin yang login lewat tab Administrator diarahkan ke dashboard admin', async () => {
    api.post.mockResolvedValue({
      data: { success: true, data: { token: 'token-uji', user: { login: 'admin', grupuser: 'admin' } } },
    })
    render(<LoginPage />)

    fireEvent.click(screen.getByText('Administrator'))
    isiForm('admin', 'rahasia123')

    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/admin'))
  })

  it('akun admin yang login lewat tab Petugas Loket ditolak', async () => {
    api.post.mockResolvedValue({
      data: { success: true, data: { token: 'token-uji', user: { login: 'admin', grupuser: 'admin' } } },
    })
    render(<LoginPage />)

    isiForm('admin', 'rahasia123')

    await waitFor(() => expect(screen.getByText(/bukan Petugas Loket/)).toBeTruthy())
    expect(push).not.toHaveBeenCalled()
  })
})
