'use client'

function formatWibTime(value) {
  if (!value) return '--:-- WIB'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--:-- WIB'
  return `${date
    .toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    .replace('.', ':')} WIB`
}

export default function ActiveTicketControlCard({
  activeTicket,
  loketLabel,
  waitingCount,
  actionLoading,
  onRecall,
  onSkip,
  onFinish,
  onCallNext,
}) {
  const isBpjs = (activeTicket?.jenisantrian || 'BPJS').toLowerCase() === 'bpjs'
  const hasActive = Boolean(activeTicket)
  const isBusy = Boolean(actionLoading)

  return (
    <div className="kotak-timbul relative overflow-hidden rounded-3xl p-6">
      <div className="absolute inset-y-0 left-0 w-2 bg-[#0D631B]" />

      {/* Top Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 pl-2">
        <span
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-extrabold uppercase ${
            hasActive ? 'bg-[#DCFCE7] text-[#0D631B]' : 'bg-slate-100 text-slate-500'
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${hasActive ? 'bg-[#16A34A]' : 'bg-slate-400'}`} />
          {hasActive ? 'SEDANG DILAYANI' : 'LOKET SIAGA'}
        </span>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-bold text-slate-700">
            {loketLabel || 'Loket 01'}
          </span>
          {hasActive && (
            <span
              className={`rounded-full px-3 py-1 text-sm font-extrabold ${
                isBpjs ? 'bg-amber-50 text-amber-800' : 'bg-sky-50 text-sky-800'
              }`}
            >
              {isBpjs ? 'BPJS Kesehatan' : 'Pasien Umum'}
            </span>
          )}
        </div>
      </div>

      {/* Hero Ticket Number */}
      <div className="mt-4 rounded-2xl border-[1.5px] border-slate-300 bg-slate-50 px-4 py-5 text-center">
        <p className="text-sm font-extrabold tracking-widest text-slate-600 uppercase">NOMOR ANTRIAN DIPANGGIL</p>
        <div className="mt-1 text-5xl font-black tracking-tight text-[#0D631B] tabular-nums">
          {activeTicket?.tiketreg || '---'}
        </div>
        <div className="mt-2.5 flex items-center justify-center gap-3 text-xs font-semibold text-slate-500">
          <span>Dipanggil: {formatWibTime(activeTicket?.waktu_dipanggil)}</span>
          {hasActive && (
            <>
              <span>•</span>
              <span className="font-bold text-amber-700">Panggilan ke-{activeTicket.jumlah_panggil || 1}</span>
            </>
          )}
        </div>
      </div>

      {/* Patient & Poli Details */}
      <div className="mt-4 rounded-2xl border-[1.5px] border-slate-300 bg-slate-50 p-4 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="block text-xs font-bold tracking-wider text-slate-600 uppercase">
              NAMA PASIEN & NO. REKAM MEDIS
            </span>
            <p className="mt-0.5 text-sm font-black text-slate-800">
              {activeTicket?.pasien?.nama || (hasActive ? 'Pasien Pendaftaran' : 'Belum ada pasien dipanggil')}
            </p>
            <p className="mt-0.5 text-sm text-slate-500">
              No. RM: <strong>{activeTicket?.norm || '-'}</strong>
            </p>
          </div>
          {hasActive && (
            <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-sky-700 shadow-2xs">
              {activeTicket?.norm ? 'Pasien Lama' : 'Pendaftaran'}
            </span>
          )}
        </div>

        <div className="mt-3 border-t border-slate-200/70 pt-3">
          <span className="block text-xs font-bold tracking-wider text-slate-600 uppercase">
            TUJUAN POLIKLINIK & DOKTER DPJP
          </span>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-extrabold text-[#0D631B]">
              {activeTicket?.poliRef?.poli || activeTicket?.poli || '-'}
            </span>
            <span className="font-semibold text-sky-700">{activeTicket?.dokterRef?.namadokter || 'Dokter Poli'}</span>
          </div>
        </div>
      </div>

      {/* Speaker Bar */}
      <div className="mt-3 flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-sm font-bold text-sky-800">
        <span>Speaker Central: Ruang Tunggu Lobby Utama</span>
        <span className="h-2 w-2 rounded-full bg-sky-500" />
      </div>

      {/* Action Buttons */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={onRecall}
          disabled={!hasActive || isBusy}
          className="interaksi-rs flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-3 text-sm font-extrabold text-slate-700 shadow-[0_3px_0_rgba(52,84,120,0.25)] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span>{actionLoading === 'recall' ? 'Memanggil...' : 'Panggil Ulang'}</span>
          {hasActive && (
            <span className="rounded-full bg-amber-600 px-1.5 py-0.5 text-xs text-white">
              x{activeTicket.jumlah_panggil || 1}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onSkip}
          disabled={!hasActive || isBusy}
          className="interaksi-rs flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-red-300 bg-red-50 px-4 py-3 text-sm font-extrabold text-red-700 shadow-[0_3px_0_rgba(180,35,24,0.25)] hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {actionLoading === 'skip' ? 'Melewati...' : 'Lewati Pasien'}
        </button>

        <button
          type="button"
          onClick={onFinish}
          disabled={!hasActive || isBusy}
          className="interaksi-rs col-span-2 flex items-center justify-center gap-2 rounded-xl bg-[#0D631B] px-4 py-3.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {actionLoading === 'done' ? 'Menyimpan...' : 'Selesai Melayani'}
        </button>

        {/* Tombol utama loket: paling menonjol, satu baris penuh. */}
        <button
          type="button"
          onClick={onCallNext}
          disabled={hasActive || waitingCount === 0 || isBusy}
          className="interaksi-rs col-span-2 flex items-center justify-center gap-2.5 rounded-xl bg-[#15803D] px-4 py-4 text-base font-extrabold text-white shadow-[0_4px_0_rgba(6,61,16,0.45)] hover:bg-[#0D631B] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 010 7.07" />
          </svg>
          {actionLoading === 'call' ? 'Memanggil...' : 'Panggil Berikutnya'}
          {!hasActive && waitingCount > 0 && (
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-sm">{waitingCount} menunggu</span>
          )}
        </button>
      </div>
    </div>
  )
}
