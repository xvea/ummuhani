'use client'

import Link from 'next/link'

export default function BpjsSepStatusCard() {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-white bg-white/95 p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#0D631B]">
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
            />
          </svg>
        </div>
        <div>
          <p className="text-xs font-extrabold text-slate-800">Sinkronisasi Data BPJS & SEP</p>
          <p className="text-[11px] font-semibold text-emerald-700">V-Claim terhubung aktif • Siap cetak</p>
        </div>
      </div>

      <Link
        href="/dashboard/petugas/pendaftaran"
        className="shrink-0 rounded-xl bg-sky-50 px-3.5 py-2 text-xs font-extrabold text-sky-800 transition hover:bg-sky-100"
      >
        Buka SEP Pasien
      </Link>
    </div>
  )
}
