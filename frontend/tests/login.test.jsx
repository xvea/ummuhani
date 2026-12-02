import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Activity } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '@/lib/api'
import LoginPage from '@/app/login/page'

const replace = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
}))

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

function isiForm(username, password) {
  fireEvent.change(screen.getByPlaceholderText('Masukkan Username / NIP'), { target: { value: username } })
  fireEvent.change(screen.getByPlaceholderText('Masukkan Password'), { target: { value: password } })
  fireEvent.click(screen.getByText('Sign In'))
}

function loginBerhasil(user) {
  api.post.mockResolvedValue({ data: { success: true, data: { token: 'token-uji', user } } })
}

beforeEach(() => {
  api.get.mockResolvedValue({ data: { success: true } })
  window.localStorage.clear()
  window.history.replaceState(null, '', '/login')
})

afterEach(() => {
  window.localStorage.clear()
})

describe('Halaman Login (FR-01)', () => {
  it('menampilkan tab Petugas Loket dan Administrator', () => {
    render(<LoginPage />)
    expect(screen.getByText('Petugas Loket')).toBeTruthy()
    expect(screen.getByText('Administrator')).toBeTruthy()
  })

  it('kredensial salah menampilkan "Login Gagal" dengan pesan sesuai Figma', async () => {
    api.post.mockRejectedValue({ response: { status: 401, data: { success: false, message: 'Login Gagal' } } })
    render(<LoginPage />)

    isiForm('admin', 'salah')

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Login Gagal:'))
    expect(screen.getByRole('alert').textContent).toContain('Username atau password tidak sesuai')
    expect(screen.getByRole('alert').textContent).not.toContain('Login Gagal: Login Gagal')
    expect(replace).not.toHaveBeenCalled()
  })

  it('mengirim tab yang dipilih ke Backend dan mengarahkan admin ke dashboard admin', async () => {
    loginBerhasil({ login: 'admin', grupuser: 'admin' })
    render(<LoginPage />)

    fireEvent.click(screen.getByText('Administrator'))
    isiForm(' admin ', 'rahasia123')

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/admin'))
    expect(api.post).toHaveBeenCalledWith('/auth/login', { login: 'admin', password: 'rahasia123', grupuser: 'admin' })
  })

  it('petugas diarahkan ke dashboard petugas', async () => {
    loginBerhasil({ login: 'siti.loket1', grupuser: 'petugas', loket: 1 })
    render(<LoginPage />)

    isiForm('siti.loket1', 'rahasia123')

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/petugas'))
    expect(api.post.mock.calls[0][1].grupuser).toBe('petugas')
  })

  it('akun yang login lewat tab yang salah menampilkan pesan dari Backend', async () => {
    api.post.mockRejectedValue({
      response: { status: 403, data: { message: 'Akun ini terdaftar sebagai Administrator. Silakan pilih tab Administrator.' } },
    })
    render(<LoginPage />)

    isiForm('admin', 'rahasia123')

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('pilih tab Administrator'))
    expect(replace).not.toHaveBeenCalled()
  })

  it('akun nonaktif menampilkan pesan untuk menghubungi Administrator', async () => {
    api.post.mockRejectedValue({ response: { status: 403, data: { message: 'Akun Anda dinonaktifkan. Hubungi Administrator.' } } })
    render(<LoginPage />)

    isiForm('rina.loket4', 'rahasia123')

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('dinonaktifkan'))
  })

  it('server tidak bisa dihubungi menampilkan pesan jaringan', async () => {
    api.post.mockRejectedValue(new Error('Network Error'))
    render(<LoginPage />)

    isiForm('admin', 'rahasia123')

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Server tidak dapat dihubungi'))
  })

  it('tidak lagi menyimpan token di cookie yang bisa dibaca JavaScript', async () => {
    loginBerhasil({ login: 'siti.loket1', grupuser: 'petugas', loket: 1 })
    render(<LoginPage />)

    isiForm('siti.loket1', 'rahasia123')

    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(document.cookie).not.toContain('auth_token')
    expect(window.localStorage.getItem('user_info')).toBeNull()
  })
})

describe('Login: ingat perangkat loket', () => {
  it('menyimpan username dan nomor loket bila dicentang, tanpa password', async () => {
    loginBerhasil({ login: 'siti.loket1', grupuser: 'petugas', loket: 1 })
    render(<LoginPage />)

    fireEvent.click(screen.getByLabelText('Ingat perangkat loket ini'))
    isiForm('siti.loket1', 'rahasia123')

    await waitFor(() => expect(replace).toHaveBeenCalled())
    const tersimpan = window.localStorage.getItem('perangkat_loket')
    expect(JSON.parse(tersimpan)).toEqual({ login: 'siti.loket1', loket: 1 })
    expect(tersimpan).not.toContain('rahasia123')
  })

  it('perangkat yang diingat mengisi username dan menampilkan loket aktif', () => {
    window.localStorage.setItem('perangkat_loket', JSON.stringify({ login: 'siti.loket1', loket: 1 }))
    render(<LoginPage />)

    expect(screen.getByPlaceholderText('Masukkan Username / NIP').value).toBe('siti.loket1')
    expect(screen.getByText('Loket Aktif: #01')).toBeTruthy()
    expect(screen.getByLabelText('Ingat perangkat loket ini').checked).toBe(true)
  })

  it('tanpa perangkat yang diingat, label loket aktif tidak ditampilkan', () => {
    render(<LoginPage />)
    expect(screen.queryByText(/Loket Aktif/)).toBeNull()
  })

  it('centang dihapus → data perangkat dilupakan saat login', async () => {
    window.localStorage.setItem('perangkat_loket', JSON.stringify({ login: 'siti.loket1', loket: 1 }))
    loginBerhasil({ login: 'siti.loket1', grupuser: 'petugas', loket: 1 })
    render(<LoginPage />)

    fireEvent.click(screen.getByLabelText('Ingat perangkat loket ini'))
    isiForm('siti.loket1', 'rahasia123')

    await waitFor(() => expect(replace).toHaveBeenCalled())
    expect(window.localStorage.getItem('perangkat_loket')).toBeNull()
  })
})

describe('Login: tampilan', () => {
  it('kepala halaman hanya logo, Rumah Sakit Umum, dan portal masuk (tanpa tulisan SISTEM ANTRIAN)', () => {
    render(<LoginPage />)
    expect(screen.queryByText('SISTEM ANTRIAN')).toBeNull()
    expect(screen.getByText('Rumah Sakit Umum')).toBeTruthy()
    expect(screen.getByText(/Portal Masuk Petugas Loket/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Masuk untuk Memulai Sesi Anda')
  })

  it('Lupa Password? tampak bisa ditekan saat kursor diarahkan', () => {
    render(<LoginPage />)
    const tombol = screen.getByText('Lupa Password?')
    expect(tombol.className).toContain('cursor-pointer')
    expect(tombol.className).toContain('hover:underline')
  })
})

describe('Login: pesan hilang otomatis', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('pesan Login Gagal muncul dengan animasi dan hilang sendiri setelah 6 detik', async () => {
    vi.useFakeTimers()
    api.post.mockRejectedValue({ response: { status: 401, data: { message: 'Login Gagal' } } })
    render(<LoginPage />)
    fireEvent.change(screen.getByPlaceholderText('Masukkan Username / NIP'), { target: { value: 'admin' } })
    fireEvent.change(screen.getByPlaceholderText('Masukkan Password'), { target: { value: 'salah' } })
    // act async: menunggu jawaban login dan menjalankan efek (timer pesan) sebelum waktu dimajukan.
    await act(async () => {
      fireEvent.click(screen.getByText('Sign In'))
    })
    expect(screen.getByRole('alert').className).toContain('animate-pesan-masuk')
    // Pastikan efek pesan (pemasangan timer) sudah berjalan sebelum waktu dimajukan.
    await act(async () => {})

    act(() => vi.advanceTimersByTime(5999))
    expect(screen.getByRole('alert').className).toContain('animate-pesan-masuk')
    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByRole('alert').className).toContain('animate-pesan-keluar')
    act(() => vi.advanceTimersByTime(300))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('petunjuk Lupa Password hilang sendiri setelah 8 detik', () => {
    vi.useFakeTimers()
    render(<LoginPage />)
    fireEvent.click(screen.getByText('Lupa Password?'))
    expect(screen.getByRole('note').className).toContain('animate-pesan-masuk')

    act(() => vi.advanceTimersByTime(8000))
    expect(screen.getByRole('note').className).toContain('animate-pesan-keluar')
    act(() => vi.advanceTimersByTime(300))
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('login gagal kedua kali menampilkan pesan lagi', async () => {
    api.post.mockRejectedValue({ response: { status: 401, data: { message: 'Login Gagal' } } })
    render(<LoginPage />)
    isiForm('admin', 'salah')
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    fireEvent.click(screen.getByLabelText('Tutup pesan'))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())

    fireEvent.click(screen.getByText('Sign In'))
    await waitFor(() => expect(screen.getByRole('alert').className).toContain('animate-pesan-masuk'))
  })
})

describe('Login: keterangan dan bantuan', () => {
  it('menampilkan keterangan sesi berakhir dari proxy', () => {
    window.history.replaceState(null, '', '/login?sesi=berakhir')
    render(<LoginPage />)
    expect(screen.getByRole('status').textContent).toContain('Sesi Anda telah berakhir')
  })

  it('menampilkan keterangan server terputus dari proxy', () => {
    window.history.replaceState(null, '', '/login?server=terputus')
    render(<LoginPage />)
    expect(screen.getByRole('status').textContent).toContain('Server tidak dapat dihubungi')
  })

  it('Lupa Password menampilkan petunjuk menghubungi Administrator', () => {
    render(<LoginPage />)
    fireEvent.click(screen.getByText('Lupa Password?'))
    expect(screen.getByRole('note').textContent).toContain('Hubungi Administrator')
  })

  it('menampilkan status server dari /api/health', async () => {
    render(<LoginPage />)
    await waitFor(() => expect(screen.getByText('Server Online')).toBeTruthy())
    expect(api.get).toHaveBeenCalledWith('/health')
  })

  it('menampilkan server tidak terhubung bila /api/health gagal', async () => {
    api.get.mockRejectedValue(new Error('Network Error'))
    render(<LoginPage />)
    await waitFor(() => expect(screen.getByText('Server Tidak Terhubung')).toBeTruthy())
  })
})

// Next.js 16 (cacheComponents) tidak membuang halaman saat berpindah, tetapi menyembunyikannya dengan <Activity>.
// Saat kembali ke /login (Keluar Sistem, tombol Back), state halaman lama ikut kembali.
describe('Login: kembali ke halaman login setelah masuk', () => {
  it('tombol Sign In tidak macet di "Memproses..." dan password dikosongkan', async () => {
    loginBerhasil({ login: 'admin', grupuser: 'admin' })
    const { rerender } = render(
      <Activity mode="visible">
        <LoginPage />
      </Activity>
    )
    fireEvent.click(screen.getByText('Administrator'))
    isiForm('admin', 'rahasia123')
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard/admin'))

    // Pindah ke dashboard (halaman login disembunyikan), lalu kembali lagi ke login.
    rerender(
      <Activity mode="hidden">
        <LoginPage />
      </Activity>
    )
    rerender(
      <Activity mode="visible">
        <LoginPage />
      </Activity>
    )

    const tombol = screen.getByRole('button', { name: /Sign In/ })
    expect(tombol.disabled).toBe(false)
    expect(screen.getByPlaceholderText('Masukkan Password').value).toBe('')
  })

  it('pesan error lama tidak muncul lagi saat halaman login dibuka kembali', async () => {
    api.post.mockRejectedValue({ response: { status: 401, data: { message: 'Login Gagal' } } })
    const { rerender } = render(
      <Activity mode="visible">
        <LoginPage />
      </Activity>
    )
    isiForm('admin', 'salah')
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())

    rerender(
      <Activity mode="hidden">
        <LoginPage />
      </Activity>
    )
    rerender(
      <Activity mode="visible">
        <LoginPage />
      </Activity>
    )
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Login: tanpa nama sistem luar (Keputusan 19)', () => {
  it('tidak menyebut SIMRS, BPJS, SEP, Dukcapil, atau SatuSehat', () => {
    const { container } = render(<LoginPage />)
    expect(container.textContent).not.toMatch(/SIMRS|BPJS|\bSEP\b|Dukcapil|SatuSehat/i)
    expect(screen.getByText(/password dari Admin RS/)).toBeTruthy()
  })
})
