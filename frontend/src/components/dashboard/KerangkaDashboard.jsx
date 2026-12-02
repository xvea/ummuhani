'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import api from '@/lib/api'
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { gantiTema, langgananTema, muatTemaTersimpan, temaSekarang } from '@/lib/tema'
import { formatLoket, MENU, menuAktif } from './menu'

// Kerangka halaman Petugas Loket dan Admin: sidebar menu, jam, kartu pengguna, dan tombol Keluar Sistem.
// Akses halaman sudah diperiksa src/proxy.js; data pengguna diambil dari /api/auth/me.

const SesiContext = createContext({ user: null })

// Jarak pengecekan sesi berkala (milidetik).
export const INTERVAL_CEK_SESI = 60 * 1000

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
    <span className="flex items-center gap-4">
      <span className="flex items-center gap-2 text-xl font-extrabold tabular-nums">
        <Ikon nama="jam" className="h-5 w-5 text-[var(--tema-utama)]" />
        {jam.replaceAll('.', ':')} <span className="text-sm font-bold text-[var(--tema-teks-2)]">WIB</span>
      </span>
      <span className="h-6 w-px bg-[var(--tema-garis)]" />
      <span className="text-base font-semibold text-[var(--tema-teks-2)]">{tanggal}</span>
    </span>
  )
}

// Sakelar tema matahari/bulan di pojok kanan header. Tema baru menyebar dari sakelar ke seluruh layar.
function SaklarTema() {
  const tema = useSyncExternalStore(langgananTema, temaSekarang, () => 'terang')
  const gelap = tema === 'gelap'

  const handleKlik = (event) => {
    const kotak = event.currentTarget.getBoundingClientRect()
    gantiTema({ x: kotak.left + kotak.width / 2, y: kotak.top + kotak.height / 2 })
  }

  return (
    <button
      type="button"
      onClick={handleKlik}
      aria-label={gelap ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
      aria-pressed={gelap}
      title={gelap ? 'Tema terang' : 'Tema gelap'}
      className="saklar-tema relative flex h-10 w-[5.25rem] shrink-0 items-center justify-between rounded-full border-[1.5px] border-[var(--tema-garis)] bg-[var(--tema-permukaan-2)] px-2.5 shadow-[inset_0_2px_4px_rgba(0,0,0,0.12)] transition hover:brightness-105 active:scale-95"
    >
      <span
        aria-hidden="true"
        className="bulat absolute top-[3px] left-[3px] h-8 w-8 rounded-full bg-amber-500 shadow-[0_2px_6px_rgba(0,0,0,0.25)]"
      />
      <svg
        className="ikon-matahari relative z-10 h-5 w-5 text-white"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
      <svg
        className="ikon-bulan relative z-10 h-5 w-5 text-[var(--tema-teks-2)]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    </button>
  )
}

function kurangiAnimasi() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export default function KerangkaDashboard({ role, children }) {
  const pathname = usePathname()
  const menu = MENU[role]
  const [user, setUser] = useState(null)
  const [keluar, setKeluar] = useState(false)
  const navRef = useRef(null)
  const penandaRef = useRef(null)
  const isiRef = useRef(null)

  // Tema yang dipilih di komputer ini (bawaan Terang).
  useLayoutEffect(() => {
    muatTemaTersimpan()
  }, [])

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
    // Data pengguna hanya diganti bila isinya berubah (misalnya nomor loket dipindah Admin).
    const periksaSesi = () =>
      api
        .get('/auth/me')
        .then((res) => {
          if (!aktif) return
          const baru = res.data.data
          setUser((lama) => (JSON.stringify(lama) === JSON.stringify(baru) ? lama : baru))
        })
        .catch(() => {})
    periksaSesi()
    // B27: sesi juga diperiksa berkala dan saat jendela dibuka lagi, sehingga sesi yang berakhir (login di perangkat
    // lain, akun dinonaktifkan Admin, waktu habis) langsung diarahkan ke Login walaupun petugas tidak menekan apa pun.
    const timer = setInterval(periksaSesi, INTERVAL_CEK_SESI)
    const saatTampil = () => {
      if (document.visibilityState === 'visible') periksaSesi()
    }
    document.addEventListener('visibilitychange', saatTampil)
    return () => {
      aktif = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', saatTampil)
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
      <div className="tema-dashboard latar-dashboard flex min-h-screen">
        <aside className="sticky top-0 z-10 flex h-screen w-64 shrink-0 flex-col border-r-[1.5px] border-[var(--tema-kerangka-garis)] bg-[image:var(--tema-kerangka)] shadow-[4px_0_24px_rgba(15,23,42,0.08)]">
          <div className="px-6 pt-6 pb-4">
            <img
              src="/logo.svg"
              alt="Logo RS Ummu Hani"
              width={150}
              height={60}
              className="h-auto w-36 rounded-xl bg-[var(--tema-logo-alas)] px-1.5 py-1"
            />
          </div>

          <nav ref={navRef} className="relative flex-1 overflow-y-auto px-4" aria-label="Menu dashboard">
            <p className="mb-2 px-2 text-xs font-bold tracking-wider text-[var(--tema-teks-2)] uppercase">{menu.judul}</p>
            <span
              ref={penandaRef}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1 w-1.5 rounded-full bg-[var(--tema-utama)] opacity-0 transition-[transform,height,opacity] duration-300 ease-out motion-reduce:transition-none"
            />
            <ul className="space-y-1">
              {menu.item.map((item) => {
                const aktifMenu = menuAktif(pathname, item, menu.item[0].href)
                const isi = (
                  <>
                    <Ikon nama={item.ikon} />
                    <span className="flex flex-col">
                      <span className="text-[0.95rem] font-semibold">{item.label}</span>
                      {item.keterangan && (
                        <span className={`text-xs ${aktifMenu ? 'opacity-90' : 'text-[var(--tema-teks-2)]'}`}>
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
                            ? 'bg-[var(--tema-utama)] text-[var(--tema-utama-teks)] shadow-[0_4px_12px_rgba(0,0,0,0.22)]'
                            : 'text-[var(--tema-teks)] hover:translate-x-1 hover:bg-[var(--tema-menu-hover)] hover:text-[var(--tema-utama)]'
                        }`}
                      >
                        {isi}
                      </Link>
                    ) : (
                      <span
                        aria-disabled="true"
                        title="Halaman ini sedang disiapkan"
                        className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-[var(--tema-teks-2)] opacity-60"
                      >
                        {isi}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="kotak-timbul m-4 rounded-2xl p-4">
            <p className="truncate text-sm font-bold">{user?.namalengkap ?? 'Memuat...'}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--tema-utama)]">
              <span className="h-2 w-2 rounded-full bg-[var(--tema-utama)]" />
              Online · {menu.label}
              {loket ? ` · ${loket}` : ''}
            </p>
            <button
              type="button"
              onClick={handleKeluar}
              disabled={keluar}
              className="interaksi-rs mt-3 flex w-full items-center justify-center gap-2 rounded-lg border-[1.5px] border-[var(--tema-merah-garis)] bg-[var(--tema-merah-lembut)] py-2 text-sm font-bold text-[var(--tema-merah)] hover:brightness-95 disabled:opacity-60"
            >
              <Ikon nama="keluar" className="h-4 w-4" />
              {keluar ? 'Keluar...' : 'Keluar Sistem'}
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header ramping (U1): Loket, jam, tanggal lebih besar (U2), sakelar tema di pojok kanan. */}
          <header className="sticky top-0 z-10 flex h-16 items-center justify-end gap-5 border-b-[1.5px] border-[var(--tema-kerangka-garis)] bg-[image:var(--tema-kerangka-h)] px-8 shadow-sm">
            {loket && (
              <span className="rounded-full bg-[var(--tema-utama)] px-4 py-1.5 text-lg font-extrabold text-[var(--tema-utama-teks)]">
                {loket}
              </span>
            )}
            <JamWib />
            <SaklarTema />
          </header>
          <main ref={isiRef} className="flex-1 p-8">
            {children}
          </main>
        </div>
      </div>
    </SesiContext.Provider>
  )
}
