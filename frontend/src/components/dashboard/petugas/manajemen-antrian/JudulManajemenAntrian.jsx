'use client'

export default function JudulManajemenAntrian({
  onExportCsv,
  onRefresh,
  onCallNext,
  loading,
  calling,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-black tracking-tight text-slate-800">Manajemen Data Antrian Pasien</h1>
            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-[#0D631B] uppercase">
              POLIKLINIK & RAWAT JALAN
            </span>
          </div>
          <p className="mt-1 text-sm font-medium text-slate-600">
            Monitoring dan pengelolaan antrian pendaftaran serta poli
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportCsv}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-slate-50"
          >
            Export Excel/CSV
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-sky-800 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-sky-50 disabled:opacity-50"
          >
            {loading ? 'Memuat...' : 'Refresh Data'}
          </button>
          <button
            type="button"
            onClick={onCallNext}
            disabled={calling}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:opacity-50"
          >
            {calling ? 'Memanggil...' : '+ Panggil Antrian'}
          </button>
        </div>
      </div>
    </div>
  )
}
