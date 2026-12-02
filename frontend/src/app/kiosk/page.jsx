'use client'

import { useRouter } from 'next/navigation'
import api from '@/lib/api'
import { createKioskSocket, gabungRuang } from '@/lib/socket'
import { simpanKioskIdDariAlamat } from '@/lib/kiosk'
import KioskId from '@/components/kiosk/KioskId'
import { useEffect, useState } from 'react'

export default function KioskWelcomePage() {
  const router = useRouter()
  const [antrianCount, setAntrianCount] = useState({
    bpjs: 0,
    umum: 0,
  })

  // Kiosk ID dari pintasan Chrome perangkat ini (/kiosk?kiosk=KSK-UMH-02), disimpan untuk halaman Kiosk lain (F24).
  useEffect(() => {
    simpanKioskIdDariAlamat(window.location.search)
  }, [])

  useEffect(() => {
    let aktif = true

    // Jumlah pasien yang masih menunggu, dihitung Backend per jenis penjamin (GET /api/kiosk).
    const fetchAntrianSummary = async () => {
      try {
        const res = await api.get('/kiosk')
        const ringkasan = res.data?.data?.ringkasan
        if (aktif && ringkasan) {
          setAntrianCount({ bpjs: Number(ringkasan.bpjs) || 0, umum: Number(ringkasan.umum) || 0 })
        }
      } catch (error) {
        console.error('Gagal memuat total antrian:', error)
      }
    }

    fetchAntrianSummary()

    // Cadangan bila koneksi real-time terputus.
    const interval = setInterval(fetchAntrianSummary, 15000)
    const socket = createKioskSocket()
    const lepasRuang = gabungRuang(socket, 'join:kiosk', fetchAntrianSummary)
    socket.on('queue:update', fetchAntrianSummary)

    return () => {
      aktif = false
      clearInterval(interval)
      lepasRuang()
      socket.off('queue:update', fetchAntrianSummary)
      socket.disconnect()
    }
  }, [])

  return (
    <div className="skala-kiosk flex h-screen w-full flex-col justify-between overflow-hidden latar-rs font-sans select-none">
      <header className="z-10 flex w-full shrink-0 items-center justify-between bg-white px-10 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="Logo RS Ummu Hani" height={75} width={100} />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-340 flex-1 flex-col items-center justify-center overflow-y-auto px-10 pt-10 pb-14">
        <div className="mb-9 text-center">
          <h1 className="text-[40px] leading-tight font-black tracking-tight text-[#111C2D] uppercase md:text-[48px]">
            SELAMAT DATANG DI <span className="text-[#0D631B]">RS UMMU HANI</span>
          </h1>
          <p className="mt-2 text-lg font-medium text-[#334155] md:text-xl">
            Sentuh jenis penjaminan untuk mengambil nomor tiket antrian pendaftaran
          </p>
        </div>

        <div className="grid w-full grid-cols-1 gap-8 md:grid-cols-2">
          {/* Seluruh kartu bisa disentuh (layar sentuh Kiosk), bukan hanya tombol "Tekan Disini" */}
          <button
            type="button"
            onClick={() => router.push('/kiosk/daftar?jenis=bpjs')}
            aria-label="Pasien BPJS: ambil nomor antrian"
            className="group kotak-timbul timbul-hijau interaksi-rs relative flex w-full cursor-pointer overflow-hidden rounded-[28px] text-left"
          >
            <div className="w-3.5 shrink-0 bg-[#0D631B]" />

            <div className="flex flex-1 flex-col justify-between p-8">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex h-15 w-15 items-center justify-center rounded-2xl bg-[#A3F69C] p-3.5 shadow-sm">
                  <svg
                    className="h-8 w-8 text-[#002204]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="M12 8v8" />
                    <path d="M8 12h8" />
                  </svg>
                </div>

                <span className="flex items-center gap-1.5 rounded-full bg-[#40493D] px-4 py-1.5 text-sm font-bold tracking-wider text-white uppercase">
                  <svg
                    className="h-4 w-4 text-[#A3F69C]"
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
                  JKN / KIS
                </span>
              </div>

              <div className="mb-7 text-left">
                <h2 className="text-3xl font-extrabold tracking-tight text-[#0D631B] uppercase md:text-4xl">
                  PASIEN BPJS
                </h2>
                <p className="mt-1.5 text-base font-medium text-[#334155] md:text-lg">
                  Membawa Kartu BPJS / KTP / Rujukan Faskes Tingkat 1
                </p>
              </div>

              <span
                aria-hidden="true"
                className="flex w-full items-center justify-between rounded-2xl bg-[#0D631B] px-7 py-4 text-lg font-bold text-white shadow-md transition-all group-hover:bg-[#002204] group-active:scale-[0.99] md:text-xl"
              >
                <span>Tekan Disini</span>
                <svg className="h-5 w-5 md:h-6 md:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </span>
            </div>
          </button>

          {/* Seluruh kartu bisa disentuh (layar sentuh Kiosk), bukan hanya tombol "Tekan Disini" */}
          <button
            type="button"
            onClick={() => router.push('/kiosk/daftar?jenis=umum')}
            aria-label="Pasien Umum: ambil nomor antrian"
            className="group kotak-timbul timbul-biru interaksi-rs relative flex w-full cursor-pointer overflow-hidden rounded-[28px] text-left"
          >
            <div className="w-3.5 shrink-0 bg-[#005A8A]" />

            <div className="flex flex-1 flex-col justify-between p-8">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex h-15 w-15 items-center justify-center rounded-2xl bg-[#CCE2F8] p-3.5 shadow-sm">
                  <svg
                    className="h-8 w-8 text-[#001D31]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <line x1="2" y1="10" x2="22" y2="10" />
                  </svg>
                </div>

                <span className="flex items-center gap-1.5 rounded-full bg-[#0074B0] px-4 py-1.5 text-sm font-bold tracking-wider text-white uppercase">
                  <svg
                    className="h-4 w-4 text-[#CCE5FF]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="6" width="20" height="12" rx="2" />
                    <circle cx="12" cy="12" r="2" />
                    <path d="M6 12h.01M18 12h.01" />
                  </svg>
                  NON-BPJS
                </span>
              </div>

              <div className="mb-7 text-left">
                <h2 className="text-3xl font-extrabold tracking-tight text-[#005A8A] uppercase md:text-4xl">
                  PASIEN UMUM
                </h2>
                <p className="mt-1.5 text-base font-medium text-[#334155] md:text-lg">
                  Pembayaran Mandiri, Tunai/Debit, atau Asuransi Rekanan
                </p>
              </div>

              <span
                aria-hidden="true"
                className="flex w-full items-center justify-between rounded-2xl bg-[#005A8A] px-7 py-4 text-lg font-bold text-white shadow-md transition-all group-hover:bg-[#001D31] group-active:scale-[0.99] md:text-xl"
              >
                <span>Tekan Disini</span>
                <svg className="h-5 w-5 md:h-6 md:w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </span>
            </div>
          </button>
        </div>

        {/* ================= BAR PETUNJUK BERKAS & INFO ANTRIAN ================= */}
        <div className="mt-7 flex w-full flex-col items-center justify-between gap-4 kotak-timbul timbul-amber rounded-2xl px-6 py-4 md:flex-row">
          <div className="flex items-center gap-4 text-left">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FC820C]/20 text-[#964900]">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <circle cx="9" cy="10" r="2" />
                <path d="M15 8h2" />
                <path d="M15 12h2" />
                <path d="M7 16h10" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#111C2D]">Petunjuk Berkas</h3>
              <p className="mt-0.5 text-base font-medium text-[#1E293B]">
                Harap siapkan <strong className="font-bold text-[#111C2D]">KTP asli</strong> &amp; surat rujukan (jika ada) sebelum menuju loket pendaftaran
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-col gap-1 text-base font-medium text-[#334155]">
            <div className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-[#0D631B]" />
              <span>
                Antrian BPJS: <strong className="font-extrabold text-[#111C2D]">{antrianCount.bpjs} Org</strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-block h-3 w-3 rounded-full bg-[#005A8A]" />
              <span>
                Antrian Umum: <strong className="font-extrabold text-[#111C2D]">{antrianCount.umum} Org</strong>
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* ================= FOOTER KIOSK ================= */}
      <footer className="z-10 flex w-full shrink-0 items-center justify-between border-t-2 border-slate-300 bg-white px-10 py-4 text-sm text-[#334155]">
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
          <KioskId />
        </div>
      </footer>
    </div>
  )
}
