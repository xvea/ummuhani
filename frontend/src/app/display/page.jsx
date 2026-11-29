'use client'

import api from '@/lib/api'
import { createKioskSocket } from '@/lib/socket'
import { useCallback, useEffect, useRef, useState } from 'react'

const POLI_THEMES = [
  {
    border: 'border-emerald-200',
    headerBg: 'bg-[#0D631B]',
    tagBg: 'bg-emerald-50 text-[#0D631B]',
    numberText: 'text-[#0D631B]',
    badgeBg: 'bg-[#0D631B] text-white',
  },
  {
    border: 'border-blue-200',
    headerBg: 'bg-[#1D4ED8]',
    tagBg: 'bg-blue-50 text-[#1D4ED8]',
    numberText: 'text-[#1D4ED8]',
    badgeBg: 'bg-[#1D4ED8] text-white',
  },
  {
    border: 'border-purple-200',
    headerBg: 'bg-[#7E22CE]',
    tagBg: 'bg-purple-50 text-[#7E22CE]',
    numberText: 'text-[#7E22CE]',
    badgeBg: 'bg-[#7E22CE] text-white',
  },
  {
    border: 'border-orange-200',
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
    duration: '03:45 / 05:20',
  },
  {
    title: 'Cuci Tangan Pakai Sabun Sebelum & Sesudah Beraktivitas',
    body: 'Langkah sederhana 20 detik dengan air mengalir efektif mencegah penularan infeksi di lingkungan rumah sakit.',
    duration: '01:20 / 04:10',
  },
  {
    title: 'Gerakan Masyarakat Hidup Sehat (GERMAS)',
    body: 'Lakukan aktivitas fisik minimal 30 menit setiap hari dan periksa kesehatan secara berkala di poliklinik.',
    duration: '02:15 / 03:50',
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

  const logAudioError = useCallback(async (message, code = 'AUDIO_TTS_ERROR', extra = {}) => {
    try {
      await api.post('/logs/audio-error', {
        message: String(message).slice(0, 500),
        code,
        page: '/display',
        ...extra,
      })
    } catch {
      // Abaikan jika logging gagal agar tidak mengganggu tampilan
    }
  }, [])

  const speakAnnouncement = useCallback(
    (payload) => {
      if (!audioEnabledRef.current) return
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setAudioBlocked(true)
        logAudioError('Browser tidak mendukung Web Speech API (speechSynthesis)', 'TTS_UNSUPPORTED', {
          poli: payload?.poli,
          tiketreg: payload?.tiketreg,
        })
        return
      }

      try {
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(payload.text)
        utterance.lang = 'id-ID'
        utterance.rate = 0.95
        utterance.pitch = 1
        utterance.onerror = (event) => {
          const errType = event?.error || 'unknown'
          if (errType === 'not-allowed' || errType === 'audio-busy') {
            setAudioBlocked(true)
          }
          logAudioError(`SpeechSynthesis error: ${errType}`, 'TTS_PLAYBACK_ERROR', {
            poli: payload?.poli,
            tiketreg: payload?.tiketreg,
          })
        }
        window.speechSynthesis.speak(utterance)
      } catch (err) {
        setAudioBlocked(true)
        logAudioError(err?.message || 'Gagal memutar suara TTS', 'TTS_EXCEPTION', {
          poli: payload?.poli,
          tiketreg: payload?.tiketreg,
        })
      }
    },
    [logAudioError]
  )

  const unlockAudio = () => {
    setAudioEnabled(true)
    setAudioBlocked(false)
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume()
        const testUtterance = new SpeechSynthesisUtterance('')
        testUtterance.lang = 'id-ID'
        window.speechSynthesis.speak(testUtterance)
      } catch {
        // Abaikan
      }
    }
  }

  const fetchInitialDisplay = useCallback(async () => {
    try {
      const res = await api.get('/antrian/display')
      const rawPolies = res.data?.data?.polies || []
      const openPolies = sortPolies(rawPolies.filter((p) => p.aktifonline === 1 || p.aktifonline === true)).map(
        (p) => ({
          ...p,
          waitingQueue: Array.isArray(p.waitingQueue) ? p.waitingQueue : [],
        })
      )
      setPolies(openPolies)

      const firstCalled = openPolies.find((p) => p.currentQueue)
      if (firstCalled?.currentQueue) {
        setActiveCall((prev) =>
          prev || {
            ...firstCalled.currentQueue,
            nama_poli: firstCalled.poli,
            lokasi: firstCalled.lokasi,
            namadokter: firstCalled.namadokter,
          }
        )
      }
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

    const handleConnect = () => {
      setSocketConnected(true)
      socket.emit('join:display')
      fetchInitialDisplay()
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

          if (actionType === 'skip' || actionType === 'done') {
            const isSameCurrent = p.currentQueue?.tiketreg === queue.tiketreg
            return {
              ...p,
              currentQueue: isSameCurrent ? null : p.currentQueue,
            }
          }

          return p
        })
      )

      if (actionType === 'call' || actionType === 'recall') {
        setActiveCall((prev) => ({
          ...queue,
          nama_poli: queue.poliRef?.poli || prev?.nama_poli || queue.poli,
          lokasi: queue.poliRef?.lokasi || prev?.lokasi || null,
          namadokter: queue.dokterRef?.namadokter || prev?.namadokter || null,
        }))
      }
    }

    const handleQueueTts = (payload) => {
      if (!payload) return
      setActiveCall((prev) => ({
        ...prev,
        tiketreg: payload.tiketreg || payload.nomor_tiket || prev?.tiketreg,
        poli: payload.poli || prev?.poli,
        nama_poli: payload.nama_poli || prev?.nama_poli,
        loket: payload.loket ?? prev?.loket,
      }))

      setIsNewCallPulse(true)
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current)
      pulseTimerRef.current = setTimeout(() => setIsNewCallPulse(false), 6000)

      if (payload.text) {
        speakAnnouncement(payload)
      }
    }

    const handlePoliChange = ({ actionType, poli }) => {
      if (!poli?.kode_poli) return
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
      socket.off('connect', handleConnect)
      socket.off('disconnect', handleDisconnect)
      socket.off('queue:update', handleQueueUpdate)
      socket.off('queue:tts', handleQueueTts)
      socket.off('poli:update', handlePoliChange)
      socket.off('poli:status', handlePoliChange)
      socket.disconnect()
    }
  }, [fetchInitialDisplay, speakAnnouncement])

  const activePoliObj = polies.find((p) => p.kode_poli === activeCall?.poli)
  const heroTicket = activeCall?.tiketreg || '---'
  const heroPoliName = (activeCall?.nama_poli || activePoliObj?.poli || 'POLIKLINIK UTAMA').toUpperCase()
  const heroDoctor = activeCall?.namadokter || activePoliObj?.namadokter || null
  const heroLokasi = (activeCall?.lokasi || activePoliObj?.lokasi || 'LANTAI 1 • RUANG PENDAFTARAN').toUpperCase()
  const heroLoketText = activeCall?.loket ? `MENUJU KE LOKET ${activeCall.loket}` : 'MENUJU KE RUANG PERIKSA'
  const currentSlide = HEALTH_SLIDES[slideIndex]

  return (
    <div className="flex min-h-screen w-full flex-col justify-between bg-[url('/bg1.png')] bg-cover bg-no-repeat font-sans select-none">
      {/* Top Header Bar */}
      <header className="z-10 flex w-full shrink-0 items-center justify-between bg-white px-8 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="Logo RS Ummu Hani" height={64} width={96} />
        </div>

        <div className="flex items-center gap-4">
          <span
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-extrabold tracking-wide uppercase ${
              socketConnected ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FFDAD6] text-[#93000A]'
            }`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${socketConnected ? 'bg-[#16A34A]' : 'bg-[#DC2626]'}`} />
            {socketConnected ? 'ONLINE' : 'TERPUTUS'}
          </span>

          <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-1.5 text-right">
            <svg className="h-5 w-5 text-[#1E3A8A]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" strokeWidth="2" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 7v5l3 2" />
            </svg>
            <div>
              <div className="text-sm leading-tight font-black text-[#111C2D]">{clock.time}</div>
              <div className="text-[10px] font-semibold text-slate-500">{clock.date}</div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-between gap-5 px-8 py-5">
        {/* Upper Section: 2-Column Asymmetric Split */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Main Call Card */}
          <div
            className={`relative flex flex-col justify-between overflow-hidden rounded-[24px] border bg-white/95 p-6 shadow-[0_12px_32px_rgba(17,28,45,0.08)] transition-all lg:col-span-7 ${
              isNewCallPulse ? 'border-[#16A34A] ring-4 ring-[#A3F69C]/60' : 'border-white'
            }`}
          >
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#0D631B] via-[#F59E0B] to-[#0D631B]" />

            {/* Top Status Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-1.5 rounded-lg bg-[#0D631B] px-3.5 py-1.5 text-xs font-extrabold tracking-wide text-white uppercase">
                  SEDANG DIPANGGIL
                </span>
                {isNewCallPulse && (
                  <span className="flex animate-pulse items-center gap-1.5 rounded-lg bg-[#FEF3C7] px-3 py-1.5 text-xs font-extrabold text-[#B45309] uppercase">
                    <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                    PANGGILAN BARU
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={audioBlocked ? unlockAudio : () => setAudioEnabled((prev) => !prev)}
                className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-extrabold uppercase transition ${
                  audioBlocked
                    ? 'animate-pulse bg-[#FEF3C7] text-[#92400E]'
                    : audioEnabled
                      ? 'bg-[#0D631B] text-white'
                      : 'bg-slate-200 text-slate-600'
                }`}
              >
                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
            <div className="my-6 flex flex-col items-center text-center">
              <p className="text-xs font-extrabold tracking-widest text-slate-500 uppercase">
                NOMOR ANTRIAN POLIKLINIK UTAMA
              </p>
              <div className="mt-2 text-7xl font-black tracking-tight text-[#0D631B] md:text-8xl">{heroTicket}</div>
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-5 py-2 text-sm font-black tracking-wide text-[#0D631B] uppercase">
                <span>→ {heroLoketText}</span>
              </div>
            </div>

            {/* Bottom Info Bar */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-100 bg-slate-50/90 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0D631B] text-white">
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                    />
                  </svg>
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold tracking-wider text-slate-500 uppercase">
                    TUJUAN POLIKLINIK & DOKTER
                  </span>
                  <span className="block text-base font-black text-[#111C2D] uppercase">{heroPoliName}</span>
                  {heroDoctor && <span className="block text-xs font-semibold text-slate-600">{heroDoctor}</span>}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left sm:text-right">
                <span className="block text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                  LOKASI PEMERIKSAAN
                </span>
                <span className="block text-sm font-black text-[#0D631B] uppercase">{heroLokasi}</span>
              </div>
            </div>
          </div>

          {/* Right Media / Health Education Panel */}
          <div className="flex flex-col overflow-hidden rounded-[24px] border border-white bg-white/95 p-4 shadow-[0_12px_32px_rgba(17,28,45,0.08)] lg:col-span-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black tracking-wide text-[#111C2D] uppercase">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#1D4ED8]" />
                <span>IKLAN LAYANAN MASYARAKAT - KEMENKES & GERMAS</span>
              </div>
              <span className="flex items-center gap-1.5 rounded-md bg-[#DC2626] px-2.5 py-1 text-[10px] font-black text-white uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                LIVE BROADCAST
              </span>
            </div>

            <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-[#0284C7] via-[#0369A1] to-[#065F46] p-5 text-white">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold backdrop-blur-xs">
                  Kemenkes RI Edukasi Sehat
                </span>
                <span className="rounded-md bg-black/30 px-2 py-0.5 text-[10px] font-bold">1080p HD</span>
              </div>

              <div className="my-6 flex flex-col items-center text-center">
                <button
                  type="button"
                  onClick={() => setMediaPlaying((prev) => !prev)}
                  aria-label={mediaPlaying ? 'Jeda edukasi' : 'Putar edukasi'}
                  className="mb-4 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-white/40 bg-white/20 backdrop-blur-xs transition hover:bg-white/30"
                >
                  {mediaPlaying ? (
                    <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
                    </svg>
                  ) : (
                    <svg className="ml-0.5 h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>
                <h3 className="text-lg leading-snug font-black">{currentSlide.title}</h3>
                <p className="mt-2 max-w-sm text-xs leading-relaxed text-white/90">{currentSlide.body}</p>
              </div>

              <div className="flex items-center justify-between gap-3 text-[11px] font-semibold text-white/85">
                <span>Edukasi Visual Aktif</span>
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                  <div className="h-full w-2/3 rounded-full bg-white" />
                </div>
                <span>{currentSlide.duration}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Section: Open Polies Grid */}
        <section aria-label="Daftar Antrian Poliklinik Terbuka">
          {polies.length === 0 ? (
            <div className="rounded-2xl border border-white bg-white/85 p-6 text-center text-sm font-bold text-slate-500">
              Belum ada poliklinik yang dibuka saat ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {polies.map((poli, idx) => {
                const theme = POLI_THEMES[idx % POLI_THEMES.length]
                const currentNumber = poli.currentQueue?.tiketreg || '---'
                const nextNumber = poli.waitingQueue?.[0]?.tiketreg || (poli.totalMenunggu > 0 ? `${poli.totalMenunggu} Menunggu` : '-')
                const isServing = Boolean(poli.currentQueue?.tiketreg)

                return (
                  <div
                    key={poli.kode_poli}
                    className={`flex flex-col justify-between rounded-2xl border ${theme.border} bg-white/95 p-4 shadow-[0_6px_20px_rgba(17,28,45,0.05)]`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate rounded-lg px-3 py-1 text-[11px] font-black tracking-wide text-white uppercase ${theme.headerBg}`}
                      >
                        {poli.poli}
                      </span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${theme.tagBg}`}>
                        Poli {String(poli.urutan || idx + 1).padStart(2, '0')}
                      </span>
                    </div>

                    <div className="my-3 flex items-center justify-between gap-2">
                      <div>
                        <span className="block text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
                          NOMOR ANTRIAN
                        </span>
                        <span className={`block text-4xl leading-none font-black tracking-tight ${theme.numberText}`}>
                          {currentNumber}
                        </span>
                      </div>

                      <div className="text-right">
                        <span
                          className={`inline-block rounded-md px-2.5 py-1 text-[10px] font-black uppercase ${
                            isServing ? theme.badgeBg : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isServing ? 'DILAYANI' : 'MENUNGGU'}
                        </span>
                        <span className="mt-1 block text-[11px] font-bold text-slate-500">
                          Berikutnya: {nextNumber}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] font-semibold text-slate-500">
                      <span className="truncate">{poli.namadokter || `Dokter ${poli.poli}`}</span>
                      <span className="ml-2 shrink-0">{poli.lokasi || 'Lantai 1'}</span>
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
