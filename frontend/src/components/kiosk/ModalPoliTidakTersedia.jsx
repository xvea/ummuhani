'use client'

import { useEffect, useState } from 'react'
import { alasanTidakTersedia, jadwalUtama } from '@/lib/kiosk'

const DETIK_KEMBALI = 30

// Kiosk 4 (Figma "Peringatan Poli Sedang Tutup"): muncul saat pasien menyentuh poli yang tutup atau penuh,
// atau saat Backend menolak tiket (POLI_CLOSED / POLI_FULL). Tertutup sendiri setelah 30 detik.
export default function ModalPoliTidakTersedia({ poli, jenis, pesan, jam, onTutup }) {
  const [sisaDetik, setSisaDetik] = useState(DETIK_KEMBALI)

  useEffect(() => {
    const timer = setInterval(() => {
      setSisaDetik((detik) => Math.max(detik - 1, 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (sisaDetik === 0) onTutup()
  }, [sisaDetik, onTutup])

  const penuh = jenis === 'penuh'
  const alasan = poli ? alasanTidakTersedia(poli, jam) : null
  const jadwal = poli ? jadwalUtama(poli, jam) : null
  const judul = penuh
    ? 'KUOTA ANTRIAN PENUH'
    : jenis === 'tutup'
      ? 'POLIKLINIK SEDANG TUTUP'
      : jenis === 'terputus'
        ? 'KIOSK SEDANG TERPUTUS'
        : 'TIDAK DAPAT MENGAMBIL ANTRIAN'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="judul-poli-tidak-tersedia"
    >
      <div className="animate-pesan-masuk kotak-timbul timbul-amber w-full max-w-xl rounded-[28px] px-10 py-8 text-center">
        <div className="mx-auto mb-5 h-1.5 w-16 rounded-full bg-[#964900]" />
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[#FFDCC3] text-[#964900]">
          <svg className="h-10 w-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" strokeDasharray="3 2" />
            <path d="M12 7v5l3 2" />
          </svg>
        </div>
        <span className="inline-block rounded-full bg-[#FFDCC3]/70 px-4 py-1 text-sm font-bold tracking-wider text-[#2F1500] uppercase">
          {jenis === 'terputus' ? 'Status Koneksi Kiosk' : 'Status Layanan Klinik'}
        </span>
        <h3 id="judul-poli-tidak-tersedia" className="mt-3 text-3xl font-black tracking-tight text-[#111C2D]">
          {judul}
        </h3>
        <p className="mt-3 text-lg font-medium text-[#334155]">
          {pesan || (
            <>
              Mohon maaf, <strong className="font-bold text-[#964900]">{poli?.poli}</strong> saat ini belum menerima
              pendaftaran antrian karena {alasan?.lengkap}
            </>
          )}
        </p>

        {jadwal && (
          <div className="mt-6 flex items-center gap-4 rounded-2xl border border-[#CCE2F8] bg-[#F0F3FF] px-5 py-4 text-left">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#CCE2F8] text-[#001D31]">
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-bold tracking-wider text-[#334155] uppercase">Jadwal praktek hari ini</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-2xl font-extrabold text-[#0D631B]">
                Pukul {jadwal.jam_mulai} – {jadwal.jam_selesai} WIB
                {!jadwal.hadir && (
                  <span className="rounded bg-[#FFDAD6] px-2 py-0.5 text-sm font-bold text-[#93000A]">TIDAK HADIR</span>
                )}
              </p>
              <p className="text-base text-[#334155]">
                Dokter: <strong className="font-bold text-[#111C2D]">{jadwal.namadokter}</strong>
                {jadwal.spesialisasi ? ` (${jadwal.spesialisasi})` : ''}
              </p>
            </div>
          </div>
        )}

        {jenis !== 'terputus' && (
          <p className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 px-5 py-3 text-left text-base text-[#334155]">
            Silakan pilih poliklinik lain yang masih buka, atau tanyakan kepada{' '}
            <strong className="font-bold">Petugas Informasi</strong> di samping mesin kiosk ini.
          </p>
        )}

        <button
          type="button"
          onClick={onTutup}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-2xl bg-[#0D631B] px-6 py-4 text-xl font-extrabold text-white shadow-md transition hover:bg-[#002204] active:scale-[0.99]"
        >
          <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          {jenis === 'terputus' ? 'KEMBALI' : 'KEMBALI PILIH POLI LAIN'}
        </button>
        <p className="mt-3 text-sm font-medium text-[#334155]" aria-live="polite">
          Layar kembali otomatis ke daftar poli dalam <strong>{sisaDetik}</strong> detik
        </p>
      </div>
    </div>
  )
}
