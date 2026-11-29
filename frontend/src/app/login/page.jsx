'use client'

import { useRouter } from 'next/navigation'
import PesanSementara from '@/components/PesanSementara'
import api from '@/lib/api'
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'

// Data "Ingat perangkat loket ini": username dan nomor loket terakhir di komputer ini (tanpa password/token).
const KUNCI_INGAT = 'perangkat_loket'
const DASHBOARD = { admin: '/dashboard/admin', petugas: '/dashboard/petugas' }

const PESAN_KREDENSIAL = 'Username atau password tidak sesuai. Silakan periksa kembali kredensial Anda.'
const PESAN_SERVER = 'Server tidak dapat dihubungi. Periksa jaringan komputer ini atau hubungi petugas IT.'

const tanpaLangganan = () => () => {}

function bacaPerangkat() {
  try {
    return window.localStorage.getItem(KUNCI_INGAT)
  } catch {
    return null
  }
}

function parsePerangkat(raw) {
  try {
    const data = raw ? JSON.parse(raw) : null
    return typeof data?.login === 'string' ? data : null
  } catch {
    return null
  }
}

// Keterangan dari proxy: ?sesi=berakhir atau ?server=terputus.
function bacaKeterangan() {
  const params = new URLSearchParams(window.location.search)
  if (params.get('sesi') === 'berakhir') return 'Sesi Anda telah berakhir. Silakan login kembali.'
  if (params.get('server') === 'terputus') return PESAN_SERVER
  return ''
}

function pesanLoginGagal(err) {
  if (!err?.response) return PESAN_SERVER
  const message = err.response.data?.message
  if (!message || message === 'Login Gagal') return PESAN_KREDENSIAL
  return message
}

export default function LoginPage() {
  const router = useRouter()
  const perangkatRaw = useSyncExternalStore(tanpaLangganan, bacaPerangkat, () => null)
  const perangkat = parsePerangkat(perangkatRaw)
  const keterangan = useSyncExternalStore(tanpaLangganan, bacaKeterangan, () => '')

  const [activeTab, setActiveTab] = useState('petugas')
  // null = belum diketik, pakai username perangkat yang diingat.
  const [loginInput, setLoginInput] = useState(null)
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(null)
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  // Bertambah setiap ada error baru, agar pesan yang sama tetap muncul ulang dengan animasi.
  const [errorKe, setErrorKe] = useState(0)
  const [keteranganDitutup, setKeteranganDitutup] = useState(false)
  const [infoLupa, setInfoLupa] = useState(false)
  const [statusServer, setStatusServer] = useState('memeriksa')

  const nilaiLogin = loginInput ?? perangkat?.login ?? ''
  const ingat = rememberMe ?? Boolean(perangkat)

  useEffect(() => {
    let aktif = true
    api
      .get('/health')
      .then(() => aktif && setStatusServer('online'))
      .catch(() => aktif && setStatusServer('terputus'))
    return () => {
      aktif = false
    }
  }, [])

  // Next.js 16 menyembunyikan halaman dengan <Activity> saat berpindah (bukan membuangnya), sehingga state
  // ikut kembali ketika /login dibuka lagi (setelah login, Keluar Sistem, atau tombol Back). Saat halaman
  // disembunyikan, kembalikan tombol Sign In, kosongkan password, dan hapus pesan lama.
  useLayoutEffect(() => {
    return () => {
      setLoading(false)
      setPassword('')
      setErrorMessage('')
      setInfoLupa(false)
    }
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMessage('')
    setLoading(true)

    try {
      // Tab yang dipilih ikut dikirim; Backend menolak bila role akun berbeda, sebelum sesi dibuat.
      const response = await api.post('/auth/login', {
        login: nilaiLogin.trim(),
        password,
        grupuser: activeTab,
      })
      const { user } = response.data.data

      // Sesi disimpan Backend di cookie HttpOnly. Di sini hanya username dan loket yang diingat.
      try {
        if (ingat) window.localStorage.setItem(KUNCI_INGAT, JSON.stringify({ login: user.login, loket: user.loket ?? null }))
        else window.localStorage.removeItem(KUNCI_INGAT)
      } catch {
        // Penyimpanan browser tidak tersedia; login tetap berjalan.
      }

      setPassword('')
      router.replace(DASHBOARD[user.grupuser])
    } catch (err) {
      setErrorMessage(pesanLoginGagal(err))
      setErrorKe((n) => n + 1)
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden latar-rs p-4">
      <div className="mb-6 flex flex-col items-center text-center">
        <img src="/logo.svg" alt="Logo RS Ummu Hani" height={75} width={100} />
        <span className="text-xs font-semibold tracking-widest text-emerald-800 uppercase">Rumah Sakit Umum</span>
        <p className="mt-1 text-xs font-semibold text-slate-700">Portal Masuk Petugas Loket &amp; Administrator</p>
      </div>

      <div className="kotak-rs w-full max-w-md rounded-2xl p-8">
        <div className="mb-6 text-center">
          <h1 className="text-lg font-bold text-slate-800">Masuk untuk Memulai Sesi Anda</h1>
          <p className="mt-0.5 text-xs text-slate-400">Gunakan identitas dinas yang terdaftar pada SIMRS</p>
        </div>

        <div className="mb-6 flex gap-1 rounded-xl border border-slate-200/60 bg-slate-100/80 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('petugas')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
              activeTab === 'petugas' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
            Petugas Loket
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
              activeTab === 'admin' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.8}
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
              />
            </svg>
            Administrator
          </button>
        </div>

        {keterangan && !keteranganDitutup && !errorMessage && (
          <PesanSementara
            durasi={8000}
            onTutup={() => setKeteranganDitutup(true)}
            className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800"
          >
            {keterangan}
          </PesanSementara>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">
              Username / NIP {activeTab === 'admin' ? 'Admin' : 'Petugas'}
            </label>
            <div className="relative">
              <input
                type="text"
                required
                value={nilaiLogin}
                onChange={(e) => setLoginInput(e.target.value)}
                autoComplete="username"
                placeholder="Masukkan Username / NIP"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
              <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                  />
                </svg>
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700">Password</label>
              <button
                type="button"
                onClick={() => setInfoLupa((v) => !v)}
                aria-expanded={infoLupa}
                className="cursor-pointer rounded text-[11px] font-medium text-emerald-600 underline-offset-2 transition-colors hover:text-emerald-800 hover:underline focus-visible:underline focus-visible:outline-none"
              >
                Lupa Password?
              </button>
            </div>
            <div className="relative">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="Masukkan Password"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-xs text-slate-800 placeholder-slate-400 transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
              <span className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.8}
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                  />
                </svg>
              </span>
            </div>
          </div>

          {infoLupa && (
            <PesanSementara
              role="note"
              durasi={8000}
              onTutup={() => setInfoLupa(false)}
              className="rounded-lg border border-emerald-100 bg-emerald-50 p-2.5 text-[11px] leading-relaxed text-emerald-800"
            >
              Hubungi Administrator untuk mengatur ulang password Anda. Admin dapat mengganti password di menu Manajemen Pegawai.
            </PesanSementara>
          )}

          <div className="flex items-center justify-between pt-1">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={ingat}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-emerald-600 focus:ring-emerald-500"
              />
              <span className="text-xs font-medium text-slate-600">Ingat perangkat loket ini</span>
            </label>
            {activeTab === 'petugas' && perangkat?.loket ? (
              <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-400">
                Loket Aktif: #{String(perangkat.loket).padStart(2, '0')}
              </span>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-3 text-xs font-bold text-white shadow-md shadow-emerald-600/20 transition duration-150 hover:-translate-y-0.5 hover:bg-emerald-700 hover:shadow-lg active:scale-[0.98] active:bg-emerald-800 disabled:opacity-70 disabled:hover:translate-y-0"
          >
            {loading ? 'Memproses...' : 'Sign In'}
            {!loading && (
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            )}
          </button>
        </form>

        {errorMessage && (
          <PesanSementara
            key={errorKe}
            role="alert"
            durasi={6000}
            onTutup={() => setErrorMessage('')}
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200/80 bg-red-50/90 p-3.5 text-red-700"
          >
            {(tutup) => (
              <>
                <svg className="mt-0.5 h-4 w-4 shrink-0 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
                <div className="flex-1">
                  <span className="block text-xs font-bold text-red-800">Login Gagal:</span>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-red-600">{errorMessage}</p>
                </div>
                <button type="button" aria-label="Tutup pesan" onClick={tutup} className="p-0.5 text-red-400 hover:text-red-600">
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </>
            )}
          </PesanSementara>
        )}

        <div className="mt-6 flex items-center border-t border-slate-100 pt-4 text-[11px] text-slate-500">
          <span
            className={`mr-1.5 inline-block h-2 w-2 rounded-full ${
              statusServer === 'online' ? 'bg-emerald-500' : statusServer === 'terputus' ? 'bg-red-500' : 'bg-slate-300'
            }`}
          />
          {statusServer === 'online' ? 'Server Online' : statusServer === 'terputus' ? 'Server Tidak Terhubung' : 'Memeriksa server...'}
        </div>
      </div>
    </div>
  )
}
