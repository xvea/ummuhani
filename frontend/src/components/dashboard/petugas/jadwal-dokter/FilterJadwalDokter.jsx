'use client'

import { NAMA_HARI, SEMUA_HARI } from '@/lib/jadwal-dokter'

const DAYS = [SEMUA_HARI, ...NAMA_HARI.slice(1)]

export default function FilterJadwalDokter({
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
    <div className="space-y-3 kotak-timbul rounded-3xl p-5">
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
                aria-pressed={isSelected}
                onClick={() => onDayChange(day)}
                className={`interaksi-rs rounded-full border-[1.5px] px-3.5 py-1.5 text-sm font-bold ${
                  isSelected
                    ? 'border-[#0D631B] bg-[#0D631B] text-white shadow-[0_2px_0_rgba(6,61,16,0.4)]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {day}
                {isToday ? ' (Hari Ini)' : ''}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <span>TAMPILAN:</span>
          <div className="inline-flex rounded-xl border-[1.5px] border-slate-300 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              aria-pressed={viewMode === 'table'}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                viewMode === 'table' ? 'bg-white text-[#0D631B] shadow-2xs' : 'text-slate-600'
              }`}
            >
              Tabel
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              aria-pressed={viewMode === 'grid'}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                viewMode === 'grid' ? 'bg-white text-[#0D631B] shadow-2xs' : 'text-slate-600'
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
          aria-label="Filter poliklinik"
          value={poliFilter}
          onChange={(e) => onPoliFilterChange(e.target.value)}
          className="rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3.5 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600 md:col-span-4"
        >
          <option value="all">Semua Poliklinik ({polies.length})</option>
          {polies.map((p) => (
            <option key={p.kode_poli} value={p.kode_poli}>
              {p.poli}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter status kehadiran"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3.5 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600 md:col-span-3"
        >
          <option value="all">Status Kehadiran: Semua</option>
          <option value="hadir">Hadir hari ini</option>
          <option value="tidak_hadir">Tidak hadir hari ini</option>
          <option value="tidak_praktik">Tidak praktik hari ini</option>
          <option value="nonaktif">Nonaktif</option>
        </select>

        <input
          type="search"
          aria-label="Cari dokter"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Cari nama dokter, spesialisasi, atau kode dokter..."
          className="rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3.5 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-emerald-600 md:col-span-5"
        />
      </div>
    </div>
  )
}
