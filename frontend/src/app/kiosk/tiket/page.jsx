'use client'

import { useRouter } from 'next/navigation'
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'
import TiketCetak58 from '@/components/kiosk/TiketCetak58'
import { IDENTITAS_RS } from '@/lib/identitas-rs'
import { KUNCI_TIKET_KIOSK as KUNCI_TIKET } from '@/lib/kiosk'

const AUTO_REDIRECT_SECONDS = 15
const KUNCI_DICETAK = 'kiosk_tiket_dicetak'
// Tiket yang tersimpan lebih lama dari ini tidak ditampilkan lagi (misalnya layar dibuka ulang lewat tombol kembali).
const MASA_TAMPIL_MS = 10 * 60 * 1000
// Di mesin Kiosk tiket langsung dicetak (Chrome --kiosk-printing). Isi false di .env.local saat mencoba di laptop.
const CETAK_OTOMATIS = process.env.NEXT_PUBLIC_KIOSK_CETAK_OTOMATIS !== 'false'

// Tiket disimpan halaman pilih poli di sessionStorage. Dibaca lewat useSyncExternalStore agar selalu tiket terbaru:
// Next.js 16 menyimpan halaman ini (<Activity>), sehingga useState akan menampilkan tiket pasien sebelumnya.
function bacaTiketTersimpan() {
  try {
    const raw = window.sessionStorage.getItem(KUNCI_TIKET)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data?.tiketreg && !data?.nomor_tiket) return null
    if (data.disimpan_pada && Date.now() - data.disimpan_pada > MASA_TAMPIL_MS) return null
    return raw
  } catch {
    return null
  }
}
const tanpaLangganan = () => () => {}

function sudahDicetak(kode) {
  try {
    return JSON.parse(window.sessionStorage.getItem(KUNCI_DICETAK) || '[]').includes(kode)
  } catch {
    return false
  }
}

function tandaiDicetak(kode) {
  try {
    const daftar = JSON.parse(window.sessionStorage.getItem(KUNCI_DICETAK) || '[]')
    window.sessionStorage.setItem(KUNCI_DICETAK, JSON.stringify([...daftar, kode].slice(-20)))
  } catch {
    // Abaikan bila sessionStorage tidak tersedia.
  }
}

function formatIndonesianDateTime(ticket) {
  const dateSource = ticket?.task?.task1 || ticket?.tanggalberobat || ticket?.tanggal_lokal
  if (!dateSource) return ''
  const dateObj = new Date(dateSource)
  if (Number.isNaN(dateObj.getTime())) return ''

  const datePart = dateObj.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  let timePart = ''
  if (ticket?.jamdatang) {
    timePart = String(ticket.jamdatang).slice(0, 5)
  } else {
    timePart = dateObj
      .toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace('.', ':')
  }

  return `${datePart} • ${timePart} WIB`
}

function BarcodeGraphic({ code = 'A-001' }) {
  const bars = useMemo(() => {
    const seed = String(code)
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
    return Array.from({ length: 34 }, (_, idx) => {
      const width = ((seed + idx * 7) % 3) + 1
      const gap = ((seed + idx * 3) % 2) + 1
      return { width, gap }
    })
  }, [code])

  return (
    <div className="mx-auto flex h-10 w-52 items-stretch justify-center overflow-hidden" aria-hidden="true">
      {bars.map((bar, idx) => (
        <span
          key={idx}
          className="inline-block h-full bg-[#111C2D]"
          style={{ width: `${bar.width * 2}px`, marginRight: `${bar.gap * 1.5}px` }}
        />
      ))}
    </div>
  )
}

function TiketTercetakContent() {
  const router = useRouter()

  const tiketTersimpan = useSyncExternalStore(tanpaLangganan, bacaTiketTersimpan, () => null)
  const ticket = useMemo(() => (tiketTersimpan ? JSON.parse(tiketTersimpan) : null), [tiketTersimpan])
  const [currentTime, setCurrentTime] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(AUTO_REDIRECT_SECONDS)

  // Selesai: tiket dihapus dari sessionStorage agar tidak tampil atau tercetak lagi untuk pasien berikutnya.
  const handleFinish = useCallback(() => {
    try {
      window.sessionStorage.removeItem(KUNCI_TIKET)
    } catch {
      // Abaikan bila sessionStorage tidak tersedia.
    }
    router.push('/kiosk')
  }, [router])

  // Tanpa tiket (halaman dibuka langsung atau tiket kedaluwarsa) → kembali ke layar awal, bukan menampilkan tiket contoh.
  useEffect(() => {
    if (!bacaTiketTersimpan()) router.replace('/kiosk')
  }, [router])

  // Halaman disembunyikan (<Activity>) → hitung mundur dimulai lagi dari awal untuk pasien berikutnya.
  useLayoutEffect(() => () => setSecondsLeft(AUTO_REDIRECT_SECONDS), [])

  // Cetak tiket 58 mm sekali untuk setiap tiket (tidak tercetak ulang saat layar dibuka lagi).
  const kodeCetak = ticket?.kodebooking || ticket?.tiketreg || ticket?.nomor_tiket || null
  useEffect(() => {
    if (!CETAK_OTOMATIS || !kodeCetak || sudahDicetak(kodeCetak)) return
    const timer = setTimeout(() => {
      tandaiDicetak(kodeCetak)
      window.print()
    }, 400)
    return () => clearTimeout(timer)
  }, [kodeCetak])

  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      const timeStr = now.toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      setCurrentTime(`${timeStr.replace('.', ':')} WIB`)
    }

    updateClock()
    const timer = setInterval(updateClock, 10000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    const countdown = setInterval(() => {
      setSecondsLeft((prev) => Math.max(prev - 1, 0))
    }, 1000)
    return () => clearInterval(countdown)
  }, [])

  useEffect(() => {
    if (secondsLeft === 0) handleFinish()
  }, [secondsLeft, handleFinish])

  const resetTimer = () => {
    setSecondsLeft(AUTO_REDIRECT_SECONDS)
  }

  if (!ticket) return <div className="h-screen w-full bg-[#CCE2F8]" />

  const nomorTiket = ticket.tiketreg || ticket.nomor_tiket
  const isBpjs = String(ticket.jenis_pasien || ticket.jenisantrian || '').toUpperCase() === 'BPJS'
  const namaPoli = (ticket.nama_poli || ticket.poliRef?.poli || ticket.poli || '').toUpperCase()
  const lokasiPoli = ticket.lokasi_poli || ticket.poliRef?.lokasi || null
  const sisaAntrian = Number.isFinite(Number(ticket.sisa_antrian)) ? Number(ticket.sisa_antrian) : 0
  const formattedTimestamp = formatIndonesianDateTime(ticket)
  const progressPercent = Math.max(0, Math.min(100, (secondsLeft / AUTO_REDIRECT_SECONDS) * 100))

  return (
    <>
    <div
      onClick={resetTimer}
      className="flex h-screen w-full flex-col justify-between overflow-hidden bg-[url('/bg1.png')] bg-cover bg-no-repeat font-sans select-none print:hidden"
    >
      {/* Top Bar */}
      <header className="z-10 flex w-full shrink-0 items-center justify-between bg-white px-10 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="Logo RS Ummu Hani" height={75} width={100} />
        </div>

        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 rounded-full bg-[#DCFCE7] px-4 py-2 text-xs font-extrabold text-[#166534]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
            Tiket Dicetak
          </span>
          <span className="flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-extrabold text-[#111C2D]">
            <svg className="h-4 w-4 text-[#334155]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" strokeWidth="2" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 7v5l3 2" />
            </svg>
            {currentTime || '--:-- WIB'}
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-300 flex-1 flex-col justify-center overflow-y-auto px-10 py-6">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left Column: Thermal Receipt Card */}
          <div className="flex justify-center lg:col-span-5">
            <div className="relative w-full max-w-95 drop-shadow-[0_18px_36px_rgba(17,28,45,0.12)]">
              {/* Top Dark Accent Bar */}
              <div className="h-2.5 w-full rounded-t-2xl bg-[#1E293B]" />

              {/* Ticket Body */}
              <div className="bg-white px-7 pt-5 pb-6 text-center">
                <div className="flex flex-col items-center">
                  <img src="/logo.svg" alt="Ummu Hani" className="h-8 w-auto" />
                  <p className="mt-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    {IDENTITAS_RS.alamat}
                  </p>
                </div>

                <div className="mt-3 rounded-lg bg-[#DCFCE7]/70 px-3 py-1.5 text-[11px] font-extrabold tracking-wider text-[#166534] uppercase">
                  TIKET ANTRIAN PENDAFTARAN
                </div>

                <p className="mt-4 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                  NOMOR GILIRAN ANDA
                </p>
                <div className="mt-1 text-5xl font-black tracking-tight text-[#16A34A]">{nomorTiket}</div>

                <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3.5 py-1 text-[11px] font-extrabold text-[#166534]">
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                  </svg>
                  {isBpjs ? 'PASIEN BPJS KESEHATAN' : 'PASIEN UMUM'}
                </div>

                {/* Details Box */}
                <div className="mt-5 space-y-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 text-left text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-slate-500">Tujuan Poliklinik</span>
                    <div className="text-right">
                      <span className="block font-black text-[#111C2D] uppercase">{namaPoli}</span>
                      {lokasiPoli && <span className="block text-[11px] font-medium text-slate-500">{lokasiPoli}</span>}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-500">Langkah Berikutnya</span>
                    <span className="rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-extrabold text-[#166534]">
                      Tunggu panggilan ke loket
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-500">Antrian di Depan Anda</span>
                    <span className="rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-extrabold text-[#92400E]">
                      {sisaAntrian} Pasien
                    </span>
                  </div>
                </div>

                {/* Barcode & Timestamp */}
                <div className="mt-5">
                  <BarcodeGraphic code={nomorTiket} />
                  <p className="mt-2.5 text-[11px] font-semibold text-slate-500">{formattedTimestamp}</p>
                </div>
              </div>

              {/* Serrated Bottom Edge */}
              <div
                className="h-3 w-full"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 8px 12px, transparent 6px, #ffffff 6.5px)',
                  backgroundSize: '16px 12px',
                  backgroundRepeat: 'repeat-x',
                }}
              />
            </div>
          </div>

          {/* Right Column: 3 Stacked Info & Timer Cards */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            {/* Card 1: Ambil Kertas Tiket */}
            <div className="rounded-2xl border border-white bg-white/95 p-5 shadow-[0_8px_24px_rgba(17,28,45,0.06)]">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706]">
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M12 5v14m0 0l-5-5m5 5l5-5" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-base font-black text-[#111C2D]">Ambil Kertas Tiket</h2>
                  <p className="text-xs font-medium text-slate-500">Periksa corong dispenser printer bawah</p>
                </div>
              </div>

              <div className="mt-3.5 flex items-start gap-3 rounded-xl bg-[#DCFCE7]/45 px-4 py-3 text-xs font-medium text-[#111C2D]">
                <svg className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6v-8z"
                  />
                </svg>
                <p>
                  Silakan ambil struk fisik di <strong>lubang dispenser printer bawah</strong> dan menunggu panggilan di{' '}
                  <strong>Ruang Tunggu Loket Utama</strong>.
                </p>
              </div>
            </div>

            {/* Card 2: Pantau Layar Panggilan */}
            <div className="rounded-2xl border border-white bg-white/95 p-5 shadow-[0_8px_24px_rgba(17,28,45,0.06)]">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#0284C7]">
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <rect x="2" y="4" width="20" height="14" rx="2" strokeWidth="2" />
                    <path strokeLinecap="round" strokeWidth="2" d="M8 21h8M12 18v3" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-base font-black text-[#111C2D]">Pantau Layar Panggilan</h2>
                  <p className="text-xs font-medium text-slate-500">Pengeras suara &amp; layar TV ruang tunggu</p>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed font-medium text-slate-600">
                Nomor Anda{' '}
                <span className="mx-0.5 inline-block rounded-md bg-[#DCFCE7] px-2 py-0.5 font-black text-[#166534]">
                  {nomorTiket}
                </span>{' '}
                akan dipanggil melalui pengeras suara dan layar TV ruang tunggu, beserta{' '}
                <strong>nomor loket</strong> yang harus Anda datangi.
              </p>

            </div>

            {/* Card 3: Waktu Sesi Mandiri */}
            <div className="rounded-2xl border border-white bg-white/95 p-5 shadow-[0_8px_24px_rgba(17,28,45,0.06)]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black tracking-wider text-slate-500 uppercase">WAKTU SESI MANDIRI</span>
                <span className="rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-xs font-black text-[#166534]">
                  {secondsLeft}s
                </span>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all duration-1000 ease-linear"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <p className="mt-2.5 text-xs font-medium text-slate-500">
                Layar kembali otomatis ke menu awal dalam <strong>{secondsLeft} detik</strong> jika tidak disentuh.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom CTA Button */}
        <div className="mt-7">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              handleFinish()
            }}
            className="flex w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-[#16A34A] px-8 py-4 text-base font-black tracking-wide text-white uppercase shadow-lg transition hover:bg-[#15803D] active:scale-[0.99]"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>SELESAI / AMBIL TIKET SEKARANG</span>
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </button>
        </div>
      </main>
    </div>
    <TiketCetak58
      nomor={nomorTiket}
      jenisPasien={isBpjs ? 'Pasien BPJS' : 'Pasien Umum'}
      namaPoli={namaPoli}
      lokasiPoli={lokasiPoli}
      sisaAntrian={sisaAntrian}
      waktu={formattedTimestamp}
      kodebooking={ticket.kodebooking}
    />
    </>
  )
}

export default function KioskTiketPage() {
  return (
    <Suspense fallback={<div className="h-screen w-full bg-[#CCE2F8]" />}>
      <TiketTercetakContent />
    </Suspense>
  )
}
