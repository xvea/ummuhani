'use client'

const DAYS = ['Semua Hari', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu']

export default function DoctorScheduleFilterBar({
  selectedDay,
  todayName,
  onDayChange,
  poliFilter,
  onPoliFilterChange,
  polies,
  statusFilter,
  onStatusFilterChange,
  viewMode,
  onViewModeChange,
  searchQuery,
  onSearchChange,
}) {
  return (
    <div className="space-y-3 rounded-3xl border border-white bg-white/95 p-5 shadow-sm">
      {/* Day Tabs + View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {DAYS.map((day) => {
            const isToday = todayName && day === todayName
            const isSelected = selectedDay === day
            return (
              <button
                key={day}
                type="button"
                onClick={() => onDayChange(day)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  isSelected
                    ? 'bg-[#0D631B] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {day}
                {isToday ? ' (Hari Ini)' : ''}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
          <span>TAMPILAN:</span>
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                viewMode === 'table' ? 'bg-white text-[#0D631B] shadow-2xs' : 'text-slate-500'
              }`}
            >
              Tabel
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                viewMode === 'grid' ? 'bg-white text-[#0D631B] shadow-2xs' : 'text-slate-500'
              }`}
            >
              Grid
            </button>
          </div>
        </div>
      </div>

      {/* Dropdowns + Search */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <select
          value={poliFilter}
          onChange={(e) => onPoliFilterChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white md:col-span-4"
        >
          <option value="all">Semua Poliklinik ({polies.length})</option>
          {polies.map((p) => (
            <option key={p.kode_poli} value={p.kode_poli}>
              {p.poli}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white md:col-span-3"
        >
          <option value="all">Status Kehadiran: Semua</option>
          <option value="hadir">Hadir</option>
          <option value="tidak_hadir">Tidak Hadir</option>
        </select>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari nama dokter atau kode spesialis..."
          className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600 focus:bg-white md:col-span-5"
        />
      </div>
    </div>
  )
}
