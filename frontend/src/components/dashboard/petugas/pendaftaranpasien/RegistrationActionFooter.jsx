'use client'

export default function RegistrationActionFooter({
  activeTicket,
  loketLabel,
  petugasName,
  saving,
  onReset,
  onSaveOnly,
  onSaveAndPrint,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white bg-white/95 px-6 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700 font-black text-xs">
          {activeTicket?.tiketreg || '---'}
        </div>
        <div className="text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-400 uppercase">ANTRIAN TERKAIT:</span>
            <span className="font-black text-slate-800">{activeTicket?.tiketreg || 'Belum ada'}</span>
            <span className="rounded bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-800">
              {loketLabel || 'Loket 01'}
            </span>
          </div>
          <p className="mt-0.5 font-semibold text-slate-500">{petugasName || 'Petugas Loket'}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onReset}
          disabled={saving}
          className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
        >
          Reset / Bersihkan Form
        </button>
        <button
          type="button"
          onClick={onSaveOnly}
          disabled={saving}
          className="rounded-xl bg-[#005A8A] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#00466b] disabled:opacity-50"
        >
          {saving ? 'Menyimpan...' : 'Simpan Saja'}
        </button>
        <button
          type="button"
          onClick={onSaveAndPrint}
          disabled={saving}
          className="rounded-xl bg-[#0D631B] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#094a14] disabled:opacity-50"
        >
          {saving ? 'Memproses...' : 'Simpan & Cetak SEP / Bukti Pendaftaran'}
        </button>
      </div>
    </div>
  )
}
