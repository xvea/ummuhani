'use client'

export default function PatientLookupSection({
  mode,
  onModeChange,
  normQuery,
  onNormQueryChange,
  onSearch,
  searching,
  foundPatient,
  lookupError,
}) {
  return (
    <div className="rounded-3xl border border-white bg-white/95 p-6 shadow-sm">
      <h1 className="text-lg font-black text-slate-800">Pendaftaran Pasien & Validasi Berkas</h1>
      <p className="mt-0.5 text-xs font-medium text-slate-500">
        Pilih status kunjungan dan lakukan sinkronisasi data rekam medis pasien
      </p>

      {/* Mode Tabs */}
      <div className="mt-4 inline-flex rounded-2xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => onModeChange('lama')}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            mode === 'lama' ? 'bg-[#0D631B] text-white shadow-xs' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          Pasien Lama (Sudah Ada RM)
        </button>
        <button
          type="button"
          onClick={() => onModeChange('baru')}
          className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            mode === 'baru' ? 'bg-[#0D631B] text-white shadow-xs' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          Pasien Baru (Input Registrasi)
        </button>
      </div>

      {/* Search Bar */}
      {mode === 'lama' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSearch()
          }}
          className="mt-4 flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            value={normQuery}
            onChange={(e) => onNormQueryChange(e.target.value)}
            placeholder="Masukkan No. RM pasien (contoh: 000001)..."
            className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-600 focus:bg-white"
          />
          <button
            type="submit"
            disabled={searching || !normQuery.trim()}
            className="rounded-xl bg-[#0D631B] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#094a14] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {searching ? 'Mencari...' : 'Cari Pasien'}
          </button>
          <span className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-bold text-sky-800">
            Integrasi Data Dukcapil & BPJS VClaim
          </span>
        </form>
      )}

      {/* Found Banner */}
      {foundPatient && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#0D631B]">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
              </svg>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black tracking-wider text-[#0D631B] uppercase">
                  PASIEN DITEMUKAN •
                </span>
                <span className="text-sm font-black text-slate-800">{foundPatient.nama}</span>
                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-extrabold text-[#166534]">
                  Data Valid
                </span>
              </div>
              <p className="mt-0.5 text-xs font-semibold text-slate-600">
                NO. RM: <strong className="text-slate-800">{foundPatient.norm}</strong>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Not Found / Error Feedback */}
      {lookupError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
        >
          {lookupError}
        </div>
      )}
    </div>
  )
}
