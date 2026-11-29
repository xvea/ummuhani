'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import api from '@/lib/api'
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { formatLoket, MENU, menuAktif } from './menu'

// Kerangka halaman Petugas Loket dan Admin: sidebar menu, jam, kartu pengguna, dan tombol Keluar Sistem.
// Akses halaman sudah diperiksa src/proxy.js; data pengguna diambil dari /api/auth/me.

const SesiContext = createContext({ user: null })

// Data pengguna yang sedang login untuk halaman di dalam dashboard.
export function useSesi() {
  return useContext(SesiContext)
}

const IKON = {
  dashboard: 'M4 5a1 1 0 011-1h4a1 1 0 011 1v5a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v2a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10-3a1 1 0 011-1h4a1 1 0 011 1v7a1 1 0 01-1 1h-4a1 1 0 01-1-1v-7z',
  pendaftaran: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z',
  antrian: 'M9 6h11M9 12h11M9 18h11M5 6h.01M5 12h.01M5 18h.01',
  jadwal: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  rekap: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  poli: 'M12 8v8m-4-4h8M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z',
  pegawai: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  keluar: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
  jam: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
}

function Ikon({ nama, className = 'h-5 w-5' }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={IKON[nama]} />
    </svg>
  )
}

// Jam WIB yang diperbarui setiap detik; kosong saat render di server agar tidak terjadi hydration mismatch.
function langgananDetik(callback) {
  const id = setInterval(callback, 1000)
  return () => clearInterval(id)
}
const detikSekarang = () => Math.floor(Date.now() / 1000)

function JamWib() {
  const detik = useSyncExternalStore(langgananDetik, detikSekarang, () => null)
  if (detik === null) return <span className="h-5 w-44" />
  const waktu = new Date(detik * 1000)
  const jam = waktu.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour12: false })
  const tanggal = waktu.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return (
    <span className="flex items-center gap-3 text-sm text-slate-600">
      <span className="flex items-center gap-1.5 font-bold text-slate-800 tabular-nums">
        <Ikon nama="jam" className="h-4 w-4 text-emerald-700" />
        {jam.replaceAll('.', ':')} <span className="text-xs font-semibold text-slate-500">WIB</span>
      </span>
      <span className="h-4 w-px bg-slate-200" />
      <span>{tanggal}</span>
    </span>
  )
}

function kurangiAnimasi() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export default function DashboardShell({ role, children }) {
  const pathname = usePathname()
  const menu = MENU[role]
  const [user, setUser] = useState(null)
  const [keluar, setKeluar] = useState(false)
  const navRef = useRef(null)
  const penandaRef = useRef(null)
  const isiRef = useRef(null)

  // Garis penanda menu aktif meluncur ke menu yang baru dipilih (posisi diatur langsung di DOM, tanpa state).
  useLayoutEffect(() => {
    const penanda = penandaRef.current
    const aktif = navRef.current?.querySelector('[aria-current="page"]')
    if (!penanda) return
    if (!aktif) {
      penanda.style.opacity = '0'
      return
    }
    penanda.style.transform = `translateY(${aktif.offsetTop}px)`
    penanda.style.height = `${aktif.offsetHeight}px`
    penanda.style.opacity = '1'
  }, [pathname])

  // Isi halaman muncul dengan transisi halus setiap kali pindah menu.
  useEffect(() => {
    if (kurangiAnimasi()) return
    isiRef.current?.animate?.(
      [
        { opacity: 0, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 320, easing: 'ease-out' }
    )
  }, [pathname])

  useEffect(() => {
    let aktif = true
    // Bila sesi sudah berakhir, modul API mengarahkan ke /login?sesi=berakhir.
    api
      .get('/auth/me')
      .then((res) => aktif && setUser(res.data.data))
      .catch(() => {})
    return () => {
      aktif = false
    }
  }, [])

  const handleKeluar = async () => {
    setKeluar(true)
    try {
      await api.post('/auth/logout')
    } catch {
      // Tetap keluar: cookie sesi dihapus Backend, atau sesi memang sudah tidak berlaku.
    }
    // Muat ulang penuh (bukan router.replace): semua data dan isian halaman di browser ikut terhapus,
    // sehingga pengguna berikutnya di komputer ini tidak melihat sisa sesi sebelumnya.
    window.location.replace('/login')
  }

  const loket = role === 'petugas' ? formatLoket(user?.loket) : null

  return (
    <SesiContext.Provider value={{ user }}>
      <div className="latar-dashboard flex min-h-screen">
        <aside className="sticky top-0 z-10 flex h-screen w-64 shrink-0 flex-col border-r-2 border-slate-200 bg-white shadow-[4px_0_24px_rgba(15,23,42,0.08)]">
          <div className="px-6 pt-6 pb-4">
            <img src="/logo.svg" alt="Logo RS Ummu Hani" width={150} height={60} className="h-auto w-36" />
          </div>

          <nav ref={navRef} className="relative flex-1 overflow-y-auto px-4" aria-label="Menu dashboard">
            <p className="mb-2 px-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">{menu.judul}</p>
            <span
              ref={penandaRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1 w-1.5 rounded-full bg-emerald-500 opacity-0 transition-[transform,height,opacity] duration-300 ease-out motion-reduce:transition-none"
            />
            <ul className="space-y-1">
              {menu.item.map((item) => {
                const aktifMenu = menuAktif(pathname, item, menu.item[0].href)
                const isi = (
                  <>
                    <Ikon nama={item.ikon} />
                    <span className="flex flex-col">
                      <span className="text-sm font-semibold">{item.label}</span>
                      {item.keterangan && (
                        <span className={`text-[11px] ${aktifMenu ? 'text-emerald-50' : 'text-slate-400'}`}>
                          {item.keterangan}
                        </span>
                      )}
                    </span>
                  </>
                )
                return (
                  <li key={item.href}>
                    {item.siap ? (
                      <Link
                        href={item.href}
                        aria-current={aktifMenu ? 'page' : undefined}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200 active:scale-[0.97] motion-reduce:transition-none ${
                          aktifMenu
                            ? 'bg-emerald-700 text-white shadow-md shadow-emerald-700/25'
                            : 'text-slate-600 hover:translate-x-1 hover:bg-emerald-50 hover:text-emerald-800'
                        }`}
                      >
                        {isi}
                      </Link>
                    ) : (
                      <span
                        aria-disabled="true"
                        title="Halaman ini sedang disiapkan"
                        className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-slate-400"
                      >
                        {isi}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="m-4 rounded-2xl border-2 border-slate-200 bg-slate-50 p-4">
            <p className="truncate text-sm font-bold text-slate-800">{user?.namalengkap ?? 'Memuat...'}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Online · {menu.label}
              {loket ? ` · ${loket}` : ''}
            </p>
            <button
              type="button"
              onClick={handleKeluar}
              disabled={keluar}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-200/70 py-2 text-xs font-semibold text-slate-700 transition hover:bg-red-50 hover:text-red-700 active:scale-95 disabled:opacity-60"
            >
              <Ikon nama="keluar" className="h-4 w-4" />
              {keluar ? 'Keluar...' : 'Keluar Sistem'}
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-end gap-4 border-b-2 border-slate-200 bg-white px-8 py-4 shadow-sm">
            {loket && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">{loket}</span>
            )}
            <JamWib />
          </header>
          <main ref={isiRef} className="flex-1 p-8">
            {children}
          </main>
        </div>
      </div>
    </SesiContext.Provider>
  )
}
