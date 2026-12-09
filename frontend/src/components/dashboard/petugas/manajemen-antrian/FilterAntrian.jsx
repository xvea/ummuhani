'use client'

export default function FilterAntrian({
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
    <div className="space-y-3 kotak-timbul rounded-2xl p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <input
          type="search"
          aria-label="Cari antrian"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari No Antrian, No RM, Nama Pasien..."
          className="rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3.5 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600 md:col-span-4"
        />

        <select
          aria-label="Filter poliklinik"
          value={poliFilter}
          onChange={(e) => onPoliFilterChange(e.target.value)}
          className="rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600 md:col-span-3"
        >
          <option value="all">Semua Poli</option>
          {polies.map((p) => (
            <option key={p.kode_poli} value={p.kode_poli}>
              {p.poli}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter jenis penjamin"
          value={penjaminFilter}
          onChange={(e) => onPenjaminFilterChange(e.target.value)}
          className="rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600 md:col-span-2"
        >
          <option value="all">Semua Jenis</option>
          <option value="BPJS">BPJS</option>
          <option value="Umum">Umum</option>
        </select>

        <input
          type="date"
          aria-label="Tanggal antrian"
          value={dateFilter}
          onChange={(e) => onDateFilterChange(e.target.value)}
          className="rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600 md:col-span-3"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold tracking-wider text-slate-500 uppercase">STATUS:</span>
          {statusPills.map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => onStatusFilterChange(pill.key)}
              className={`interaksi-rs rounded-full border-[1.5px] px-3 py-1 text-xs font-bold ${
                statusFilter === pill.key
                  ? 'border-[#0D631B] bg-[#0D631B] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold tracking-wider text-slate-500 uppercase">URUTAN:</span>
          <select
            aria-label="Urutan"
            value={sortOrder}
            onChange={(e) => onSortOrderChange(e.target.value)}
            className="rounded-lg border-[1.5px] border-slate-300 bg-white shadow-inner px-2.5 py-1 text-sm font-bold text-slate-700 outline-none"
          >
            <option value="asc">Waktu Tiket (Terawal)</option>
            <option value="desc">Waktu Tiket (Terbaru)</option>
          </select>
        </div>
      </div>
    </div>
  )
}
