'use client'

export default function InfoPanggilanSuara({ activeTicket, loketLabel, waitingCount = 0, dilewatiCount = 0, onDismiss, dismissed }) {
  if (dismissed) return null

  if (activeTicket) {
    return (
      <div className="kotak-timbul timbul-hijau flex items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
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

  // Loket sedang tidak melayani: ini keterangan status, bukan kesalahan. Kuning bila ada pasien menunggu,
  // abu-abu bila antrean kosong.
  const adaMenunggu = waitingCount > 0
  return (
    <div
      role="status"
      data-status-loket={adaMenunggu ? 'siap-panggil' : 'kosong'}
      className={`kotak-timbul flex items-center justify-between gap-4 rounded-2xl px-5 py-3.5 ${adaMenunggu ? 'timbul-amber' : 'timbul-abu'}`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            adaMenunggu ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-600'
          }`}
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" strokeWidth="2.2" />
            <path strokeLinecap="round" strokeWidth="2.2" d="M12 7v5l3 2" />
          </svg>
        </span>
        <div className="text-sm">
          {adaMenunggu ? (
            <>
              <p className="font-extrabold text-amber-900">Loket siap memanggil · {waitingCount} pasien menunggu</p>
              <p className="text-slate-700">
                Belum ada pasien yang sedang dilayani di {loketLabel || 'Loket 01'}. Tekan{' '}
                <strong>Panggil Berikutnya</strong> untuk memanggil nomor antrian berikutnya.
              </p>
            </>
          ) : (
            <>
              <p className="font-extrabold text-slate-800">Belum ada pasien menunggu</p>
              <p className="text-slate-600">
                {dilewatiCount > 0
                  ? `${dilewatiCount} nomor dilewati bisa dipanggil langsung dari daftar bila pasiennya datang ke loket. Nomor baru dari Kiosk akan muncul otomatis.`
                  : 'Semua antrian hari ini sudah diproses. Nomor baru dari Kiosk akan muncul otomatis di daftar.'}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
