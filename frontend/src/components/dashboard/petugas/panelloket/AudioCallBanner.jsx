'use client'

export default function AudioCallBanner({ activeTicket, loketLabel, onDismiss, dismissed }) {
  if (dismissed) return null

  if (activeTicket) {
    return (
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-white px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#0D631B]">
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07"
              />
            </svg>
          </span>
          <div className="text-sm">
            <p className="font-extrabold text-[#0D631B]">Panggilan Audio Aktif •</p>
            <p className="text-slate-600">
              Nomor antrian <strong className="text-[#0D631B]">{activeTicket.tiketreg}</strong> berhasil dipanggil ke{' '}
              <strong className="text-slate-800">{loketLabel || 'Loket 01'}</strong>. Audio pengeras suara sedang
              berbunyi.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi panggilan"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-red-200 bg-red-50/80 px-5 py-3.5 shadow-xs">
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.2"
              d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
            />
          </svg>
        </span>
        <div className="text-xs sm:text-sm">
          <p className="font-extrabold text-red-800">Perhatian: Antrian Belum Dipanggil</p>
          <p className="text-red-700/90">
            Antrian belum dipanggil atau loket tidak sedang melayani pasien. Silakan tekan tombol{' '}
            <strong>Panggil Berikutnya</strong> terlebih dahulu.
          </p>
        </div>
      </div>
      <span className="shrink-0 rounded-full bg-red-700 px-3 py-1 text-[11px] font-extrabold text-white">
        Peringatan
      </span>
    </div>
  )
}
