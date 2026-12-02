'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import api from '@/lib/api'
import { createKioskSocket, gabungRuang } from '@/lib/socket'
import { buatKunciKiosk, jamWib, statusPoli, alasanTidakTersedia, teksDokterKartu, simpanTiketKiosk } from '@/lib/kiosk'
import ModalPoliTidakTersedia from '@/components/kiosk/ModalPoliTidakTersedia'
import IkonPoli from '@/components/kiosk/IkonPoli'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

function PilihPoliContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const rawJenis = (searchParams.get('jenis') || 'bpjs').toLowerCase()
  const isBpjs = rawJenis === 'bpjs'

  const [poliList, setPoliList] = useState([])
  const [loading, setLoading] = useState(true)
  const [submittingPoli, setSubmittingPoli] = useState(null)
  // Jendela peringatan Kiosk 4: { poli, jenis: 'tutup' | 'penuh' | 'gagal', pesan }
  const [peringatan, setPeringatan] = useState(null)
  const [currentTime, setCurrentTime] = useState('')
  const [jam, setJam] = useState('')

  // Pengaman sentuhan ganda (B14): kunci tombol selama tiket diproses dan satu kunci permintaan per pasien.
  const sedangMengirim = useRef(false)
  const kunciPasien = useRef(null)

  // Next.js 16 menyembunyikan halaman (<Activity>) saat pindah halaman, bukan membuangnya.
  // Saat halaman disembunyikan, pilihan pasien sebelumnya dibersihkan agar tidak muncul lagi untuk pasien berikutnya.
  useLayoutEffect(() => {
    kunciPasien.current = buatKunciKiosk()
    return () => {
      kunciPasien.current = null
      sedangMengirim.current = false
      setSubmittingPoli(null)
      setPeringatan(null)
    }
  }, [])

  useEffect(() => {
    const updateClock = () => {
      const now = new Date()
      const timeStr = now.toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
      setCurrentTime(`${timeStr.replaceAll('.', ':')} WIB`)
      setJam(jamWib(now))
    }

    updateClock()
    const timer = setInterval(updateClock, 1000)
    return () => clearInterval(timer)
  }, [])

  // Status koneksi Kiosk ke server (Socket.io). Hijau = tersambung, merah = terputus. Dimulai "tersambung" agar
  // layar tidak berkedip merah saat halaman baru dibuka; berubah merah bila koneksi gagal atau putus.
  const [tersambung, setTersambung] = useState(true)

  const fetchAllPoli = useCallback(async () => {
    try {
      // GET /api/kiosk: poli beserta dokter & jadwal hari ini, kuota, dan status penuh.
      const res = await api.get('/kiosk')
      const rawData = res.data?.data?.polies || []

      // Urutan sudah ditentukan Backend: poli Buka dulu, lalu urutan dari Admin, lalu nama.
      setPoliList(Array.isArray(rawData) ? rawData : [])
    } catch (err) {
      console.error('Gagal mengambil daftar poliklinik:', err)
      // Tanpa jawaban sama sekali dari server = jaringan/Backend tidak terjangkau.
      if (!err?.response) setTersambung(false)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      if (active) await fetchAllPoli()
    })()

    // Status poli, kuota, dan jumlah tiket berubah real-time (Admin membuka/menutup poli, tiket diambil di Kiosk lain).
    const socket = createKioskSocket()
    const lepasRuang = gabungRuang(socket, 'join:kiosk', fetchAllPoli)
    socket.on('poli:update', fetchAllPoli)
    socket.on('poli:status', fetchAllPoli)
    socket.on('queue:update', fetchAllPoli)
    const saatTersambung = () => setTersambung(true)
    const saatTerputus = () => setTersambung(false)
    socket.on('connect', saatTersambung)
    socket.on('disconnect', saatTerputus)
    socket.on('connect_error', saatTerputus)

    return () => {
      active = false
      lepasRuang()
      socket.off('poli:update', fetchAllPoli)
      socket.off('poli:status', fetchAllPoli)
      socket.off('queue:update', fetchAllPoli)
      socket.off('connect', saatTersambung)
      socket.off('disconnect', saatTerputus)
      socket.off('connect_error', saatTerputus)
      socket.disconnect()
    }
  }, [fetchAllPoli])

  const totalOpenPoli = poliList.filter((p) => statusPoli(p) === 'buka').length

  const tutupPeringatan = useCallback(() => setPeringatan(null), [])

  const handleSelectPoli = async (poli) => {
    // Kiosk terputus dari server: tiket tidak dicetak, pasien diarahkan ke petugas informasi.
    if (!tersambung) {
      setPeringatan({
        poli: null,
        jenis: 'terputus',
        pesan: 'Kiosk sedang terputus dari server sehingga tiket belum bisa dicetak. Silakan hubungi petugas informasi di samping kiosk.',
      })
      return
    }
    // Activity Diagram #1: poli tutup / penuh → tampilkan peringatan, tiket tidak dibuat.
    const status = statusPoli(poli)
    if (status !== 'buka') {
      setPeringatan({ poli, jenis: status })
      return
    }
    if (sedangMengirim.current) return
    sedangMengirim.current = true

    setSubmittingPoli(poli.kode_poli)
    setPeringatan(null)

    try {
      if (!kunciPasien.current) kunciPasien.current = buatKunciKiosk()
      const res = await api.post('/antrian', {
        poli: poli.kode_poli,
        jenisantrian: isBpjs ? 'BPJS' : 'UMUM',
        kunci: kunciPasien.current,
      })
      const ticket = res.data?.data || res.data

      // Sisa antrian dihitung Backend dari antrean loket bersama semua poli.
      const ticketPayload = {
        ...ticket,
        nama_poli: ticket?.poliRef?.poli || poli.poli,
        lokasi_poli: ticket?.poliRef?.lokasi || poli.lokasi || null,
        sisa_antrian: Number(ticket?.sisa_antrian) || 0,
        jenis_pasien: isBpjs ? 'BPJS' : 'UMUM',
      }
      simpanTiketKiosk(ticketPayload)

      const tiketParam = ticket?.tiketreg || ticket?.nomor_tiket || ''
      router.push(`/kiosk/tiket${tiketParam ? `?tiket=${encodeURIComponent(tiketParam)}` : ''}`)
    } catch (err) {
      const errData = err?.response?.data
      const code = errData?.details?.code
      if (code === 'POLI_CLOSED' || code === 'POLI_FULL') {
        setPeringatan({ poli, jenis: code === 'POLI_FULL' ? 'penuh' : 'tutup' })
      } else {
        setPeringatan({
          poli,
          jenis: 'gagal',
          pesan: errData?.message || 'Gagal mengambil nomor antrian. Silakan coba lagi atau hubungi petugas.',
        })
      }
      fetchAllPoli()
    } finally {
      sedangMengirim.current = false
      setSubmittingPoli(null)
    }
  }

  return (
    <div className="skala-kiosk flex h-screen w-full flex-col justify-between overflow-hidden latar-rs font-sans select-none">
      <header className="z-20 flex w-full shrink-0 items-center justify-between bg-white px-10 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="Logo RS Ummu Hani" height={75} width={100} />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-340 flex-1 flex-col justify-between overflow-hidden px-10 py-4">
        {/* Bagian Atas: Navigasi Kembali, Kategori Registrasi, & Judul */}
        <div className="shrink-0">
          {/* Baris 1: Tombol Kembali & Badge Kategori Registrasi */}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => router.push('/kiosk')}
              className="kotak-timbul timbul-abu interaksi-rs flex cursor-pointer items-center gap-3 rounded-2xl px-6 py-3.5 text-base font-extrabold tracking-wide text-[#111C2D] hover:bg-slate-50"
            >
              <svg className="h-5 w-5 text-[#111C2D]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              KEMBALI
            </button>

            <div className="flex items-center gap-3">
              <span className="text-base font-bold text-[#334155]">Kategori Registrasi:</span>

              {/* Badge Dinamis: Hijau untuk BPJS, Biru untuk Umum */}
              <div
                className={`flex items-center gap-3 rounded-full px-5 py-2.5 text-white shadow-sm ${
                  isBpjs ? 'bg-[#2E7D32]' : 'bg-[#005A8A]'
                }`}
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20">
                  <svg
                    className="h-4 w-4 text-white"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                    <polyline points="22 4 12 14.01 9 11.01" />
                  </svg>
                </div>
                <div className="text-left leading-tight">
                  <span className="block text-sm font-bold tracking-widest uppercase">JENIS PASIEN</span>
                  <span className="block text-base font-extrabold tracking-wide uppercase">
                    {isBpjs ? 'BPJS KESEHATAN' : 'PASIEN UMUM'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Baris 2: Judul Halaman & Indikator Loket Buka + Jam WIB */}
          <div className="mb-4 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h1 className="text-3xl leading-none font-black tracking-tight text-[#111C2D] uppercase md:text-[34px]">
                PILIH POLIKLINIK TUJUAN
              </h1>
              <p className="mt-1.5 text-base font-medium text-[#334155] md:text-lg">
                Sentuh kartu poliklinik yang buka untuk mencetak tiket.
              </p>
            </div>

            {/* Pill Loket Buka & Jam */}
            <div
              data-status-koneksi={tersambung ? 'tersambung' : 'terputus'}
              title={tersambung ? undefined : 'Kiosk terputus dari server, sedang menyambungkan ulang'}
              role="status"
              className={`kotak-timbul flex shrink-0 items-center gap-4 rounded-2xl px-4 py-2.5 ${
                tersambung ? 'timbul-hijau' : 'timbul-merah'
              }`}
            >
              {tersambung ? (
                <div className="flex items-center gap-2 text-base font-bold tracking-wide text-[#0D631B] uppercase">
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="2" />
                    <path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14" />
                  </svg>
                  <span>POLI BUKA: {totalOpenPoli}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-base font-bold tracking-wide text-[#93000A] uppercase">
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2 2l20 20" />
                    <path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.86a10 10 0 0 1 5.17-2.69M19 12.86a10 10 0 0 0-2.3-1.6M2 8.82a15 15 0 0 1 4.17-2.65M22 8.82A15 15 0 0 0 11.4 5" />
                    <path d="M12 20h.01" />
                  </svg>
                  <span>TERPUTUS</span>
                </div>
              )}
              <span className={`h-4 w-px ${tersambung ? 'bg-[#6FB878]/60' : 'bg-[#E0716A]/60'}`} />
              <span className={`text-base font-black ${tersambung ? 'text-[#111C2D]' : 'text-[#93000A]'}`}>
                {currentTime || '--:--:-- WIB'}
              </span>
            </div>
          </div>
        </div>

        {/* ================= AREA GRID POLIKLINIK (SCROLLABLE JIKA > 6 POLI) ================= */}
        <div className="my-1 min-h-0 flex-1 overflow-y-auto pr-1">
          {loading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-[12rem] animate-pulse rounded-[24px] border border-white/80 bg-white/60 p-6"
                />
              ))}
            </div>
          ) : poliList.length === 0 ? (
            <div className="kotak-rs flex h-full items-center justify-center rounded-3xl p-10 text-center">
              <p className="text-lg font-bold text-[#334155]">Belum ada data poliklinik yang terdaftar.</p>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 gap-5 pb-2 md:grid-cols-3 ${poliList.length <= 6 ? 'h-full grid-rows-[repeat(2,minmax(12rem,1fr))]' : ''}`}
            >
              {poliList.map((poli) => {
                const status = statusPoli(poli)
                const isOpen = status === 'buka'
                const dokterKartu = teksDokterKartu(poli, jam)
                const sisaKuota = poli.sisa_kuota

                return (
                  <div
                    key={poli.kode_poli}
                    // F42: kartu bisa dipakai dengan keyboard dan pembaca layar (Tab lalu Enter/Spasi).
                    role="button"
                    tabIndex={0}
                    aria-label={`${poli.poli}, ${isOpen ? 'buka' : status === 'penuh' ? 'penuh' : 'tutup'}${
                      isOpen && sisaKuota !== null && sisaKuota !== undefined ? `, sisa ${sisaKuota}` : ''
                    }. ${isOpen ? 'Tekan untuk mengambil tiket' : 'Tekan untuk keterangan'}`}
                    onClick={() => handleSelectPoli(poli)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        handleSelectPoli(poli)
                      }
                    }}
                    className={`kotak-timbul interaksi-rs relative flex ${poliList.length <= 6 ? 'h-full' : 'h-[12rem]'} cursor-pointer overflow-hidden rounded-[24px] outline-none focus-visible:ring-4 focus-visible:ring-[#0D631B]/50 ${
                      isOpen ? 'timbul-hijau' : status === 'penuh' ? 'timbul-amber' : 'timbul-abu'
                    }`}
                  >
                    {/* Strip Vertikal Kiri (Hijau saat Buka, Abu/Biru saat Tutup) */}
                    <div
                      className={`my-5 w-2 shrink-0 rounded-r-full ${
                        isOpen ? 'bg-[#0D631B]' : status === 'penuh' ? 'bg-[#B45309]/70' : 'bg-[#8A99AD]/70'
                      }`}
                    />

                    <div className="flex min-w-0 flex-1 flex-col justify-between px-5 py-4">
                      {/* Baris Atas: Icon Poli & Badge BUKA / TUTUP */}
                      <div className="flex items-center justify-between">
                        <IkonPoli namaPoli={poli.poli} ikon={poli.ikon} aktif={isOpen} className="h-12 w-12" />

                        {isOpen ? (
                          <span className="flex items-center gap-1.5 rounded-full bg-[#A3F69C]/40 px-3 py-1 text-sm font-extrabold tracking-wider text-[#0D631B] uppercase">
                            <span className="h-2 w-2 rounded-full bg-[#0D631B]" />
                            BUKA
                          </span>
                        ) : status === 'penuh' ? (
                          <span className="flex items-center gap-1.5 rounded-full bg-[#FFDCC3] px-3 py-1 text-sm font-extrabold tracking-wider text-[#964900] uppercase">
                            <span className="h-2 w-2 rounded-full bg-[#964900]" />
                            PENUH
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 rounded-full bg-[#FFDAD6] px-3 py-1 text-sm font-extrabold tracking-wider text-[#93000A] uppercase">
                            <span className="h-2 w-2 rounded-full bg-[#93000A]" />
                            TUTUP
                          </span>
                        )}
                      </div>

                      {/* Tengah: Nama Poliklinik & Deskripsi */}
                      <div className="my-1 text-left">
                        <h2
                          className={`line-clamp-1 text-xl leading-snug font-extrabold tracking-tight ${
                            isOpen ? 'text-[#111C2D]' : 'text-[#334155]/75'
                          }`}
                        >
                          {poli.poli}
                        </h2>
                        <p
                          className={`mt-0.5 line-clamp-1 text-sm leading-relaxed font-medium ${
                            isOpen ? 'text-[#334155]' : 'text-[#334155]/65'
                          }`}
                        >
                          {poli.deskripsi || `Layanan pemeriksaan dan konsultasi ${poli.poli}`}
                        </p>
                      </div>

                      {/* Baris Bawah: Info Dokter / Status Ketersediaan */}
                      {isOpen ? (
                        <div className="flex items-center justify-between rounded-xl border border-[#6FB878]/50 bg-white/90 px-3.5 py-2 text-sm">
                          <div className="flex min-w-0 items-center gap-2 leading-snug font-bold text-[#111C2D]">
                            <svg
                              className="h-4 w-4 shrink-0 text-[#0D631B]"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3" />
                              <path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4" />
                              <circle cx="20" cy="10" r="2" />
                            </svg>
                            <span className="line-clamp-2">
                              {dokterKartu ? `${dokterKartu.nama} · ${dokterKartu.jam}` : 'Dokter jaga poliklinik'}
                            </span>
                          </div>
                          {sisaKuota !== null && sisaKuota !== undefined && sisaKuota <= 10 ? (
                            <span className="ml-2 shrink-0 text-sm font-extrabold text-[#964900]">Sisa {sisaKuota}</span>
                          ) : null}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 rounded-xl border border-[#A3B1C2]/60 bg-white/60 px-3.5 py-2 text-sm leading-snug font-bold text-[#334155]/80">
                          <svg
                            className="h-4 w-4 shrink-0 text-[#334155]/60"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          <span className="line-clamp-2">{alasanTidakTersedia(poli, jam).singkat}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
        {!loading && poliList.length > 6 && (
          <p className="mt-2 shrink-0 text-center text-base font-bold text-[#334155]">
            Geser daftar ke atas untuk melihat {poliList.length - 6} poli lainnya ↓
          </p>
        )}

      </main>

      {/* ================= FOOTER KIOSK (STICKY / FIXED DI BAWAH) ================= */}
      <footer className="z-20 flex w-full shrink-0 items-center justify-between border-t-2 border-slate-300 bg-white px-10 py-4 text-sm text-[#334155]">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FFDAD6]">
            {/* Tanda bintang bantuan (Figma): digambar agar besar dan tepat di tengah lingkaran */}
            <svg className="h-6 w-6 text-[#93000A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" aria-hidden="true">
              <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-bold text-[#111C2D]">Butuh Bantuan Pelayanan?</p>
            <p className="text-sm text-[#334155]">Silakan hubungi petugas loket informasi di samping kiosk</p>
          </div>
        </div>

        <div className="flex items-center gap-5 text-sm font-medium text-[#334155]">
          <span className="flex items-center gap-1.5">
            <svg
              className="h-4 w-4 text-[#334155]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0" />
              <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2" />
              <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8" />
              <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
            </svg>
            Sentuh Layar Untuk Memilih
          </span>
          <span className="h-4 w-px bg-[#BFCABA]" />
          <span className="font-bold tracking-wide text-[#334155]">KIOSK ID: KSK-UMH-01</span>
        </div>
      </footer>

      {submittingPoli && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs"
          role="status"
          aria-live="polite"
        >
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-white px-10 py-8 shadow-2xl">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-[#A3F69C] border-t-[#0D631B]" />
            <p className="text-lg font-extrabold text-[#111C2D]">Sedang mencetak tiket antrian...</p>
          </div>
        </div>
      )}

      {peringatan && (
        <ModalPoliTidakTersedia
          key={`${peringatan.poli?.kode_poli}-${peringatan.jenis}`}
          poli={peringatan.poli}
          jenis={peringatan.jenis}
          pesan={peringatan.pesan}
          jam={jam}
          onTutup={tutupPeringatan}
        />
      )}
    </div>
  )
}

export default function KioskPilihPoliPage() {
  return (
    <Suspense fallback={<div className="h-screen w-full bg-[#CCE2F8]" />}>
      <PilihPoliContent />
    </Suspense>
  )
}
