'use client'

import api from '@/lib/api'
import { teksDokterKartu } from '@/lib/kiosk'
import { createKioskSocket, gabungRuang } from '@/lib/socket'
import { lanjutkanSuara, speakIndonesianTts } from '@/lib/tts'
import { useCallback, useEffect, useRef, useState } from 'react'

const POLI_THEMES = [
  {
    border: 'border-emerald-400',
    // Kotak timbul: garis, warna bawah gradien, dan alas bayangan sesuai warna poli.
    timbul: '[--timbul-garis:#34D399] [--timbul-bawah:#E3F6EC] [--timbul-alas:rgba(13,99,27,0.35)]',
    headerBg: 'bg-[#0D631B]',
    tagBg: 'bg-emerald-50 text-[#0D631B]',
    numberText: 'text-[#0D631B]',
    badgeBg: 'bg-[#0D631B] text-white',
  },
  {
    border: 'border-blue-400',
    // Kotak timbul: garis, warna bawah gradien, dan alas bayangan sesuai warna poli.
    timbul: '[--timbul-garis:#60A5FA] [--timbul-bawah:#E2EDFD] [--timbul-alas:rgba(29,78,216,0.35)]',
    headerBg: 'bg-[#1D4ED8]',
    tagBg: 'bg-blue-50 text-[#1D4ED8]',
    numberText: 'text-[#1D4ED8]',
    badgeBg: 'bg-[#1D4ED8] text-white',
  },
  {
    border: 'border-purple-400',
    // Kotak timbul: garis, warna bawah gradien, dan alas bayangan sesuai warna poli.
    timbul: '[--timbul-garis:#C084FC] [--timbul-bawah:#F1E6FC] [--timbul-alas:rgba(126,34,206,0.35)]',
    headerBg: 'bg-[#7E22CE]',
    tagBg: 'bg-purple-50 text-[#7E22CE]',
    numberText: 'text-[#7E22CE]',
    badgeBg: 'bg-[#7E22CE] text-white',
  },
  {
    border: 'border-orange-400',
    // Kotak timbul: garis, warna bawah gradien, dan alas bayangan sesuai warna poli.
    timbul: '[--timbul-garis:#FB923C] [--timbul-bawah:#FDEBDC] [--timbul-alas:rgba(194,65,12,0.35)]',
    headerBg: 'bg-[#C2410C]',
    tagBg: 'bg-orange-50 text-[#C2410C]',
    numberText: 'text-[#C2410C]',
    badgeBg: 'bg-[#C2410C] text-white',
  },
]

const HEALTH_SLIDES = [
  {
    title: 'Tetap Fokus & Jaga Kesehatan di Cuaca Panas',
    body: 'Konsumsi air putih minimal 2 liter per hari dan konsumsi buah-buahan segar bervitamin tinggi.',
  },
  {
    title: 'Cuci Tangan Pakai Sabun Sebelum & Sesudah Beraktivitas',
    body: 'Langkah sederhana 20 detik dengan air mengalir efektif mencegah penularan infeksi di lingkungan rumah sakit.',
  },
  {
    title: 'Gerakan Masyarakat Hidup Sehat (GERMAS)',
    body: 'Lakukan aktivitas fisik minimal 30 menit setiap hari dan periksa kesehatan secara berkala di poliklinik.',
  },
]

function sortPolies(list) {
  return [...list].sort((a, b) => {
    const orderA = Number(a.urutan) || 999
    const orderB = Number(b.urutan) || 999
    if (orderA !== orderB) return orderA - orderB
    return String(a.poli || '').localeCompare(String(b.poli || ''), 'id')
  })
}

export default function DisplayPage() {
  const [polies, setPolies] = useState([])
  // Dokter yang hadir hari ini per poli (data Admin + kehadiran dari Jadwal Dokter), sama dengan kartu Kiosk.
  const [dokterPoli, setDokterPoli] = useState({})
  const [activeCall, setActiveCall] = useState(null)
  const [isNewCallPulse, setIsNewCallPulse] = useState(false)
  const [socketConnected, setSocketConnected] = useState(false)
  const [audioEnabled, setAudioEnabled] = useState(true)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [clock, setClock] = useState({ time: '--:--:-- WIB', date: '' })
  const [slideIndex, setSlideIndex] = useState(0)
  const [mediaPlaying, setMediaPlaying] = useState(true)

  const pulseTimerRef = useRef(null)
  const audioEnabledRef = useRef(audioEnabled)

  useEffect(() => {
    audioEnabledRef.current = audioEnabled
  }, [audioEnabled])

  const speakAnnouncement = useCallback((payload) => {
    if (!audioEnabledRef.current || !payload?.text) return
    speakIndonesianTts(payload.text, {
      page: '/display',
      poli: payload.poli,
      tiketreg: payload.tiketreg,
      jumlah_panggil: payload.jumlah_panggil,
      onBlocked: () => setAudioBlocked(true),
    })
  }, [])

  const unlockAudio = () => {
    setAudioEnabled(true)
    setAudioBlocked(false)
    // Sentuhan ini membuka izin suara browser; panggilan yang tertahan diputar lagi.
    lanjutkanSuara()
  }

  // `panggilan`: 'awal' = pakai panggilan terbaru bila ada (saat tersambung), 'tetap' = hanya perbarui kartu poli,
  // 'isiKosong' = bila nomor besar sedang kosong (nomornya baru dilewati/batal), isi dengan panggilan aktif terbaru.
  const fetchInitialDisplay = useCallback(async ({ panggilan = 'awal' } = {}) => {
    try {
      const [res, kiosk] = await Promise.all([api.get('/antrian/display'), api.get('/kiosk').catch(() => null)])
      if (kiosk) {
        const daftar = Array.isArray(kiosk.data?.data?.polies) ? kiosk.data.data.polies : []
        setDokterPoli(Object.fromEntries(daftar.map((p) => [p.kode_poli, teksDokterKartu(p)?.nama || null])))
      }
      const rawPolies = res.data?.data?.polies || []
      const openPolies = sortPolies(rawPolies.filter((p) => p.aktifonline === 1 || p.aktifonline === true)).map(
        (p) => ({
          ...p,
          waitingQueue: Array.isArray(p.waitingQueue) ? p.waitingQueue : [],
        })
      )
      setPolies(openPolies)

      const terbaru = res.data?.data?.panggilanTerakhir || openPolies.find((p) => p.currentQueue)?.currentQueue
      if (panggilan === 'isiKosong') setActiveCall((prev) => prev || terbaru || null)
      else if (panggilan === 'awal' && terbaru) setActiveCall(terbaru)
    } catch (err) {
      console.error('Gagal memuat data awal display:', err)
    }
  }, [])

  // Jam WIB real-time
  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      const timeStr = now
        .toLocaleTimeString('id-ID', {
          timeZone: 'Asia/Jakarta',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
        .replaceAll('.', ':')
      const dateStr = now.toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
      setClock({ time: `${timeStr} WIB`, date: dateStr })
    }

    updateClock()
    const timer = setInterval(updateClock, 1000)
    return () => clearInterval(timer)
  }, [])

  // Rotasi slide edukasi kesehatan (non-intrusif)
  useEffect(() => {
    if (!mediaPlaying) return
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % HEALTH_SLIDES.length)
    }, 10000)
    return () => clearInterval(timer)
  }, [mediaPlaying])

  // Socket.io Real-time (tanpa polling HTTP berulang)
  useEffect(() => {
    const socket = createKioskSocket()
    // Bergabung ulang ke ruang display dan memuat ulang data setiap kali tersambung, termasuk setelah koneksi putus.
    const lepasRuang = gabungRuang(socket, 'join:display', () => fetchInitialDisplay())
    let timerMuat = null
    // Jumlah menunggu per poli disamakan dengan server setelah perubahan status (nomor dilewati bisa kembali ke antrean).
    const muatUlangNanti = (panggilan = 'tetap') => {
      clearTimeout(timerMuat)
      timerMuat = setTimeout(() => fetchInitialDisplay({ panggilan }), 400)
    }

    const handleConnect = () => {
      setSocketConnected(true)
    }

    const handleDisconnect = () => {
      setSocketConnected(false)
    }

    const handleQueueUpdate = ({ actionType, queue }) => {
      if (!queue?.poli) return

      setPolies((prev) =>
        prev.map((p) => {
          if (p.kode_poli !== queue.poli) return p

          const waitingQueue = Array.isArray(p.waitingQueue) ? [...p.waitingQueue] : []

          if (actionType === 'create') {
            const exists = waitingQueue.some((w) => w.tiketreg === queue.tiketreg)
            const nextWaiting = exists ? waitingQueue : [...waitingQueue, queue]
            return {
              ...p,
              waitingQueue: nextWaiting,
              totalMenunggu: (Number(p.totalMenunggu) || 0) + (exists ? 0 : 1),
            }
          }

          if (actionType === 'call' || actionType === 'recall') {
            const filteredWaiting = waitingQueue.filter((w) => w.tiketreg !== queue.tiketreg)
            return {
              ...p,
              currentQueue: queue,
              waitingQueue: filteredWaiting,
              totalMenunggu:
                actionType === 'call' ? Math.max(0, (Number(p.totalMenunggu) || 1) - 1) : p.totalMenunggu,
            }
          }

          if (actionType === 'skip' || actionType === 'cancel' || actionType === 'done') {
            const isSameCurrent = p.currentQueue?.tiketreg === queue.tiketreg
            return {
              ...p,
              currentQueue: isSameCurrent ? null : p.currentQueue,
            }
          }

          // Nomor yang dilewati kembali ke antrean (Keputusan 21).
          if (actionType === 'return') {
            const exists = waitingQueue.some((w) => w.tiketreg === queue.tiketreg)
            // Kembali di urutan aslinya (nomor tiket lebih kecil = lebih dulu).
            const nextWaiting = exists
              ? waitingQueue
              : [...waitingQueue, queue].sort((a, b) => (Number(a.noantripoli) || 0) - (Number(b.noantripoli) || 0))
            return {
              ...p,
              waitingQueue: nextWaiting,
              totalMenunggu: (Number(p.totalMenunggu) || 0) + (exists ? 0 : 1),
            }
          }

          return p
        })
      )

      if (actionType === 'call' || actionType === 'recall') {
        setActiveCall({ ...queue })
      }

      // SRS AD #6: nomor yang dilewati (atau Batal) dihapus dari tampilan utama, diganti panggilan aktif lain bila ada.
      if (actionType === 'skip' || actionType === 'cancel') {
        setActiveCall((prev) => (prev?.tiketreg === queue.tiketreg ? null : prev))
        muatUlangNanti('isiKosong')
      } else if (actionType !== 'create' && actionType !== 'recall') {
        muatUlangNanti('tetap')
      }
    }

    const handleQueueTts = (payload) => {
      if (!payload) return
      setActiveCall((prev) => ({
        ...prev,
        tiketreg: payload.tiketreg || payload.nomor_tiket || prev?.tiketreg,
        poli: payload.poli || prev?.poli,
        loket: payload.loket ?? prev?.loket,
        jumlah_panggil: payload.jumlah_panggil ?? prev?.jumlah_panggil,
      }))

      setIsNewCallPulse(true)
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current)
      pulseTimerRef.current = setTimeout(() => setIsNewCallPulse(false), 6000)

      if (payload.text) {
        speakAnnouncement(payload)
      }
    }

    const handlePoliChange = ({ actionType, poli } = {}) => {
      // Siaran tanpa data poli lengkap (kehadiran/jadwal/dokter, buka-tutup semua, urutan Kiosk) tidak boleh dianggap
      // "poli tutup": cukup muat ulang dari server (dokter hadir, status, dan urutan ikut diperbarui).
      if (!poli?.kode_poli || poli.aktifonline === undefined) {
        muatUlangNanti('tetap')
        return
      }
      const isOpen = poli.aktifonline === 1 || poli.aktifonline === true

      setPolies((prev) => {
        if (actionType === 'deleted' || !isOpen) {
          return prev.filter((p) => p.kode_poli !== poli.kode_poli)
        }

        const exists = prev.some((p) => p.kode_poli === poli.kode_poli)
        if (exists) {
          return sortPolies(prev.map((p) => (p.kode_poli === poli.kode_poli ? { ...p, ...poli } : p)))
        }

        return sortPolies([
          ...prev,
          {
            ...poli,
            currentQueue: null,
            waitingQueue: [],
            totalMenunggu: 0,
          },
        ])
      })
    }

    socket.on('connect', handleConnect)
    socket.on('disconnect', handleDisconnect)
    socket.on('queue:update', handleQueueUpdate)
    socket.on('queue:tts', handleQueueTts)
    socket.on('poli:update', handlePoliChange)
    socket.on('poli:status', handlePoliChange)

    return () => {
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current)
      lepasRuang()
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('queue:update', handleQueueUpdate)
      socket.off('queue:tts', handleQueueTts)
      socket.off('poli:update', handlePoliChange)
      socket.off('poli:status', handlePoliChange)
      clearTimeout(timerMuat)
      socket.disconnect()
    }
  }, [fetchInitialDisplay, speakAnnouncement])

  const activePoliObj = polies.find((p) => p.kode_poli === activeCall?.poli)
  const heroTicket = activeCall?.tiketreg || '---'
  // Tanpa tulisan contoh (F38): nama poli, dokter, dan lokasi dari data Admin; kosong bila belum ada panggilan.
  const heroPoliName = activePoliObj?.poli ? activePoliObj.poli.toUpperCase() : activeCall?.poliRef?.poli?.toUpperCase() || '–'
  const heroDoctor = activeCall ? dokterPoli[activeCall.poli] || (activePoliObj ? 'Dokter jaga poliklinik' : null) : null
  const heroLokasi = activePoliObj?.lokasi ? activePoliObj.lokasi.toUpperCase() : activeCall ? 'IKUTI ARAHAN PETUGAS LOKET' : '–'
  const heroLoketText = !activeCall
    ? 'MENUNGGU PANGGILAN BERIKUTNYA'
    : activeCall.loket
      ? `MENUJU KE LOKET ${activeCall.loket}`
      : 'MENUJU KE RUANG PERIKSA'
  const currentSlide = HEALTH_SLIDES[slideIndex]
  // Semua kartu poli dalam satu baris: makin banyak poli buka, angka sedikit diperkecil agar tidak terpotong.
  const banyakPoli = polies.length > 4
  const ukuranNomorPoli =
    polies.length <= 4
      ? 'text-[clamp(40px,7.4vh,84px)]'
      : polies.length === 5
        ? 'text-[clamp(36px,6.4vh,72px)]'
        : 'text-[clamp(32px,5.6vh,62px)]'

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden latar-rs font-sans select-none">
      {/* Top Header Bar */}
      <header className="z-10 flex w-full shrink-0 items-center justify-between border-b-2 border-slate-200 bg-white px-[3vw] py-[0.3vh] shadow-md">
        <div className="flex items-center gap-3">
          {/* Logo dibuat sebanding tinggi header (U6) */}
          <img src="/logo.svg" alt="Logo RS Ummu Hani" className="h-[9.4vh] min-h-14 w-auto" />
        </div>

        <div className="flex items-center gap-6">
          <span
            className={`kotak-timbul flex items-center gap-2.5 rounded-full px-5 py-[0.8vh] text-[clamp(14px,1.8vh,20px)] font-extrabold tracking-wide uppercase ${
              socketConnected ? 'timbul-hijau text-[#166534]' : 'timbul-merah text-[#93000A]'
            }`}
          >
            <span className={`h-3 w-3 rounded-full ${socketConnected ? 'bg-[#16A34A]' : 'bg-[#DC2626]'}`} />
            {socketConnected ? 'ONLINE' : 'TERPUTUS'}
          </span>

          <div className="kotak-timbul timbul-biru flex items-center gap-3 rounded-2xl px-5 py-[0.8vh] text-right">
            <svg className="h-[3.4vh] w-[3.4vh] text-[#1E3A8A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" strokeWidth="2" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 7v5l3 2" />
            </svg>
            <div>
              <div className="text-[clamp(20px,2.8vh,32px)] leading-tight font-black text-[#111C2D]">{clock.time}</div>
              <div className="text-[clamp(12px,1.5vh,17px)] font-semibold text-slate-600">{clock.date}</div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex min-h-0 w-full flex-1 flex-col gap-[2.2vh] px-[3vw] py-[2.2vh]">
        {/* Upper Section: 2-Column Asymmetric Split */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-[1.6vw] lg:grid-cols-12">
          {/* Left Main Call Card */}
          <div
            className={`kotak-timbul relative flex min-h-0 flex-col justify-between gap-[1.6vh] overflow-hidden rounded-[28px] px-8 py-[2vh] transition-all lg:col-span-7 ${
              isNewCallPulse ? 'ring-8 ring-[#A3F69C]/70 [--timbul-garis:#16A34A]' : ''
            }`}
          >
            <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-[#0D631B] via-[#F59E0B] to-[#0D631B]" />

            {/* Top Status Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-2 rounded-xl bg-[#0D631B] px-5 py-[0.9vh] text-[clamp(14px,2vh,24px)] font-extrabold tracking-wide text-white uppercase">
                  SEDANG DIPANGGIL
                </span>
                {isNewCallPulse && (
                  <span className="flex animate-pulse items-center gap-2 rounded-xl bg-[#FEF3C7] px-4 py-[0.9vh] text-[clamp(14px,2vh,24px)] font-extrabold text-[#B45309] uppercase">
                    <span className="h-3 w-3 rounded-full bg-[#F59E0B]" />
                    PANGGILAN BARU
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={audioBlocked ? unlockAudio : () => setAudioEnabled((prev) => !prev)}
                className={`flex cursor-pointer items-center gap-2 rounded-full px-5 py-[0.9vh] text-[clamp(13px,1.8vh,20px)] font-extrabold uppercase transition hover:brightness-110 active:scale-95 ${
                  audioBlocked
                    ? 'animate-pulse bg-[#FEF3C7] text-[#92400E]'
                    : audioEnabled
                      ? 'bg-[#0D631B] text-white'
                      : 'bg-slate-200 text-slate-600'
                }`}
              >
                <svg className="h-[2.2vh] w-[2.2vh]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.2"
                    d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07"
                  />
                </svg>
                {audioBlocked ? 'AKTIFKAN AUDIO' : audioEnabled ? 'AUDIO AKTIF' : 'AUDIO NONAKTIF'}
              </button>
            </div>

            {/* Center Hero Display */}
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <p className="text-[clamp(16px,2.2vh,26px)] font-extrabold tracking-widest text-slate-500 uppercase">
                NOMOR ANTRIAN POLIKLINIK UTAMA
              </p>
              <div
                key={heroTicket}
                className="mt-[1vh] animate-nomor-masuk text-[clamp(100px,18.5vh,210px)] leading-none font-black tracking-tight whitespace-nowrap text-[#0D631B]"
              >
                {heroTicket}
              </div>
              <div className="mt-[1.8vh] inline-flex items-center gap-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-8 py-[1.2vh] text-[clamp(22px,3.4vh,40px)] font-black tracking-wide whitespace-nowrap text-[#0D631B] uppercase">
                <span>→ {heroLoketText}</span>
              </div>
            </div>

            {/* Bottom Info Bar */}
            <div className="kotak-timbul timbul-hijau flex flex-col justify-between gap-4 rounded-2xl px-6 py-[1.6vh] sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="flex h-[7vh] w-[7vh] shrink-0 items-center justify-center rounded-2xl bg-[#0D631B] text-white">
                  <svg className="h-[3.8vh] w-[3.8vh]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                    />
                  </svg>
                </div>
                <div>
                  <span className="block text-[clamp(12px,1.6vh,18px)] font-extrabold tracking-wider text-slate-600 uppercase">
                    TUJUAN POLIKLINIK & DOKTER
                  </span>
                  <span className="block text-[clamp(20px,3vh,34px)] leading-tight font-black text-[#111C2D] uppercase">{heroPoliName}</span>
                  {heroDoctor && <span className="block text-[clamp(14px,1.9vh,20px)] font-semibold text-slate-600">{heroDoctor}</span>}
                </div>
              </div>

              <div className="kotak-timbul rounded-xl px-5 py-[1.2vh] text-left sm:text-right">
                <span className="block text-[clamp(12px,1.5vh,17px)] font-extrabold tracking-wider text-slate-600 uppercase">
                  LOKASI PEMERIKSAAN
                </span>
                <span className="block text-[clamp(18px,2.7vh,30px)] font-black text-[#0D631B] uppercase">{heroLokasi}</span>
              </div>
            </div>
          </div>

          {/* Right Media / Health Education Panel */}
          <div className="kotak-timbul flex min-h-0 flex-col overflow-hidden rounded-[28px] p-[2vh] lg:col-span-5">
            <div className="mb-[1.6vh] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-[clamp(14px,1.9vh,22px)] font-black tracking-wide text-[#111C2D] uppercase">
                <span className="h-3 w-3 shrink-0 rounded-sm bg-[#1D4ED8]" />
                <span>IKLAN LAYANAN MASYARAKAT - KEMENKES & GERMAS</span>
              </div>
              <span className="flex shrink-0 items-center gap-2 rounded-lg bg-[#DC2626] px-3 py-[0.6vh] text-[clamp(12px,1.5vh,16px)] font-black text-white uppercase">
                <span className="h-2 w-2 rounded-full bg-white" />
                LIVE BROADCAST
              </span>
            </div>

            <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#0284C7] via-[#0369A1] to-[#065F46] p-[2.6vh] text-white">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/15 px-4 py-[0.5vh] text-[clamp(12px,1.6vh,18px)] font-bold backdrop-blur-xs">
                  Kemenkes RI Edukasi Sehat
                </span>
                <span className="rounded-md bg-black/30 px-3 py-[0.4vh] text-[clamp(11px,1.4vh,16px)] font-bold">1080p HD</span>
              </div>

              <div className="flex flex-1 flex-col items-center justify-center text-center">
                <button
                  type="button"
                  onClick={() => setMediaPlaying((prev) => !prev)}
                  aria-label={mediaPlaying ? 'Jeda edukasi' : 'Putar edukasi'}
                  className="mb-[2vh] flex h-[7vh] w-[7vh] cursor-pointer items-center justify-center rounded-full border border-white/40 bg-white/20 backdrop-blur-xs transition hover:scale-110 hover:bg-white/30 active:scale-95"
                >
                  {mediaPlaying ? (
                    <svg className="h-[2.6vh] w-[2.6vh]" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                    </svg>
                  ) : (
                    <svg className="ml-0.5 h-[2.6vh] w-[2.6vh]" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>
                <h3 className="text-[clamp(24px,3.6vh,42px)] leading-snug font-black">{currentSlide.title}</h3>
                <p className="mt-[1.6vh] max-w-2xl text-[clamp(15px,2.1vh,24px)] leading-relaxed text-white/90">{currentSlide.body}</p>
              </div>

              <div className="flex items-center justify-between gap-4 text-[clamp(12px,1.6vh,18px)] font-semibold text-white/85">
                <span>Edukasi Visual Aktif</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
                  <div
                    className="h-full rounded-full bg-white transition-[width] duration-500"
                    style={{ width: `${((slideIndex + 1) / HEALTH_SLIDES.length) * 100}%` }}
                  />
                </div>
                <span>
                  {slideIndex + 1} / {HEALTH_SLIDES.length}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Section: Open Polies Grid */}
        <section aria-label="Daftar Antrian Poliklinik Terbuka" className="h-[26vh] shrink-0">
          {polies.length === 0 ? (
            <div className="flex h-full items-center justify-center kotak-timbul rounded-3xl text-[clamp(16px,2.4vh,28px)] font-bold text-slate-600">
              Belum ada poliklinik yang dibuka saat ini.
            </div>
          ) : (
            <div className="grid h-full auto-cols-fr grid-flow-col gap-[1.6vw]">
              {polies.map((poli, idx) => {
                const theme = POLI_THEMES[idx % POLI_THEMES.length]
                const currentNumber = poli.currentQueue?.tiketreg || '---'
                const nextNumber = poli.waitingQueue?.[0]?.tiketreg || (poli.totalMenunggu > 0 ? `${poli.totalMenunggu} Menunggu` : '-')
                const isServing = Boolean(poli.currentQueue?.tiketreg)

                return (
                  <div
                    key={poli.kode_poli}
                    className={`kotak-timbul ${theme.timbul} flex min-w-0 flex-col justify-between rounded-3xl px-[1.2vw] py-[1.8vh]`}
                  >
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <span
                        className={`min-w-0 truncate rounded-xl py-[0.7vh] font-black tracking-wide text-white uppercase ${theme.headerBg} ${
                          banyakPoli ? 'px-3 text-[clamp(12px,1.6vh,18px)]' : 'px-4 text-[clamp(13px,1.8vh,20px)]'
                        }`}
                      >
                        {poli.poli}
                      </span>
                      {!banyakPoli && (
                        <span className={`shrink-0 rounded-full px-3 py-[0.4vh] text-[clamp(12px,1.5vh,16px)] font-extrabold ${theme.tagBg}`}>
                          Poli {String(poli.urutan || idx + 1).padStart(2, '0')}
                        </span>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-col gap-[0.5vh]">
                      <div className={`flex items-center gap-2 ${banyakPoli ? 'justify-start' : 'justify-between'}`}>
                        {!banyakPoli && (
                          <span className="truncate text-[clamp(12px,1.5vh,17px)] font-extrabold tracking-wider text-slate-500 uppercase">
                            NOMOR ANTRIAN
                          </span>
                        )}
                        <span
                          className={`shrink-0 rounded-lg px-3 py-[0.5vh] text-[clamp(12px,1.6vh,18px)] font-black uppercase ${
                            isServing ? theme.badgeBg : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isServing ? 'DILAYANI' : 'MENUNGGU'}
                        </span>
                      </div>
                      <span className={`block ${ukuranNomorPoli} leading-none font-black tracking-tight whitespace-nowrap ${theme.numberText}`}>
                        {currentNumber}
                      </span>
                      <span className="truncate text-[clamp(12px,1.6vh,18px)] font-bold text-slate-500">
                        Berikutnya: {nextNumber}
                      </span>
                    </div>

                    <div
                      className={`flex min-w-0 border-t border-slate-300/70 pt-[1vh] text-[clamp(12px,1.6vh,18px)] font-semibold text-slate-600 ${
                        banyakPoli ? 'flex-col' : 'items-center justify-between gap-2'
                      }`}
                    >
                      <span className="truncate" data-dokter-display={poli.kode_poli}>
                        {dokterPoli[poli.kode_poli] || 'Dokter jaga poliklinik'}
                      </span>
                      {poli.lokasi && <span className={banyakPoli ? 'truncate' : 'shrink-0'}>{poli.lokasi}</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
