'use client'

export default function QueueManagementHeader({
  openPoliCount,
  onExportCsv,
  onRefresh,
  onCallNext,
  loading,
  calling,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-100 bg-sky-50/80 px-4 py-2.5 text-xs">
        <span className="font-semibold text-sky-900">
          Sinkronisasi real-time SIMRS terhubung • {openPoliCount} Ruang Poli Aktif
        </span>
        <span className="flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-[10px] font-extrabold text-[#0D631B] uppercase">
          <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
          LIVE SERVER
        </span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-black tracking-tight text-slate-800">Manajemen Data Antrian Pasien</h1>
            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold text-[#0D631B] uppercase">
              POLIKLINIK & RAWAT JALAN
            </span>
          </div>
          <p className="mt-1 text-xs font-medium text-slate-500">
            Monitoring dan pengelolaan antrian pendaftaran serta poli secara real-time
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportCsv}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            Export Excel/CSV
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-sky-800 shadow-2xs transition hover:bg-sky-50 disabled:opacity-50"
          >
            {loading ? 'Memuat...' : 'Refresh Data'}
          </button>
          <button
            type="button"
            onClick={onCallNext}
            disabled={calling}
            className="rounded-xl bg-[#0D631B] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#094a14] disabled:opacity-50"
          >
            {calling ? 'Memanggil...' : '+ Panggil Antrian'}
          </button>
        </div>
      </div>
    </div>
  )
}
