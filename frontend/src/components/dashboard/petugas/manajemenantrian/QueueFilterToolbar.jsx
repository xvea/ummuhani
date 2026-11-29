'use client'

export default function QueueFilterToolbar({
  searchQuery,
  onSearchChange,
  poliFilter,
  onPoliFilterChange,
  polies,
  penjaminFilter,
  onPenjaminFilterChange,
  dateFilter,
  onDateFilterChange,
  statusFilter,
  onStatusFilterChange,
  sortOrder,
  onSortOrderChange,
  counts,
}) {
  const statusPills = [
    { key: 'all', label: `Semua Status (${counts.all})` },
    { key: 'waiting', label: `Menunggu (${counts.waiting})` },
    { key: 'called', label: `Sedang Dilayani (${counts.called})` },
    { key: 'done', label: `Selesai (${counts.done})` },
    { key: 'skipped', label: `Dilewati / Batal (${counts.skipped})` },
  ]

  return (
    <div className="space-y-3 rounded-2xl border border-white bg-white/95 p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari No Antrian, No RM, Nama Pasien..."
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white md:col-span-4"
        />

        <select
          value={poliFilter}
          onChange={(e) => onPoliFilterChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white md:col-span-3"
        >
          <option value="all">Semua Poli</option>
          {polies.map((p) => (
            <option key={p.kode_poli} value={p.kode_poli}>
              {p.poli}
            </option>
          ))}
        </select>

        <select
          value={penjaminFilter}
          onChange={(e) => onPenjaminFilterChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white md:col-span-2"
        >
          <option value="all">Semua Jenis</option>
          <option value="BPJS">BPJS</option>
          <option value="Umum">Umum</option>
        </select>

        <input
          type="date"
          value={dateFilter}
          onChange={(e) => onDateFilterChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white md:col-span-3"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">STATUS:</span>
          {statusPills.map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => onStatusFilterChange(pill.key)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                statusFilter === pill.key
                  ? 'bg-[#0D631B] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">URUTAN:</span>
          <select
            value={sortOrder}
            onChange={(e) => onSortOrderChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 outline-none"
          >
            <option value="asc">Waktu Tiket (Terawal)</option>
            <option value="desc">Waktu Tiket (Terbaru)</option>
          </select>
        </div>
      </div>
    </div>
  )
}
