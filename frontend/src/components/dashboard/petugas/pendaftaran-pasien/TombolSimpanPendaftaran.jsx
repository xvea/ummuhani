'use client'

export default function TombolSimpanPendaftaran({
  activeTicket,
  loketLabel,
  petugasName,
  saving,
  terkunci = false,
  onReset,
  onSaveOnly,
  onSaveAndPrint,
}) {
  return (
    <div className="kotak-timbul flex flex-wrap items-center justify-between gap-4 rounded-2xl px-6 py-4">
      {/* Tiket yang sedang dilayani di loket ini; data pendaftaran disimpan untuk tiket tersebut (U16).
          `terkunci` = loket ini belum melayani pasien, jadi belum ada tiket untuk disimpan (F45). */}
      <div className="flex items-center gap-3">
        <div className="flex h-11 min-w-11 items-center justify-center rounded-xl border-[1.5px] border-amber-300 bg-amber-50 px-2 text-sm font-black text-amber-800 tabular-nums">
          {activeTicket?.tiketreg || '---'}
        </div>
        <p className="text-sm font-semibold text-slate-600">
          <span className="font-bold text-slate-700">Tiket yang sedang dilayani:</span>{' '}
          <strong className="font-black text-slate-800">{activeTicket?.tiketreg || 'Belum ada'}</strong>
          <span className="mx-1.5 text-slate-400">·</span>
          {loketLabel || 'Loket 01'}
          <span className="mx-1.5 text-slate-400">·</span>
          Petugas: <strong className="font-bold text-slate-800">{petugasName || 'Petugas Loket'}</strong>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onReset}
          disabled={saving || terkunci}
          className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-slate-100 disabled:opacity-50"
        >
          Reset / Bersihkan Form
        </button>
        <button
          type="button"
          onClick={onSaveOnly}
          disabled={saving || terkunci}
          className="interaksi-rs rounded-xl bg-[#005A8A] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(0,58,92,0.45)] hover:bg-[#00466b] disabled:opacity-50"
        >
          {saving ? 'Menyimpan...' : 'Simpan Saja'}
        </button>
        <button
          type="button"
          onClick={onSaveAndPrint}
          disabled={saving || terkunci}
          className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:opacity-50"
        >
          {saving ? 'Memproses...' : 'Simpan & Cetak Bukti Pendaftaran'}
        </button>
      </div>
    </div>
  )
}
