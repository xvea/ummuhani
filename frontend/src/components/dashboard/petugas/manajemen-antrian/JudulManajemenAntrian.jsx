'use client'

import { useState } from 'react'

export default function JudulManajemenAntrian({
  onExport,
  bisaEkspor = true,
  onRefresh,
  onCallNext,
  loading,
  calling,
}) {
  const [menuEkspor, setMenuEkspor] = useState(false)

  const pilih = (format) => {
    setMenuEkspor(false)
    onExport?.(format)
  }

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
          {/* Pilihan format ekspor: Excel (.xlsx) selalu rapi per kolom, CSV untuk aplikasi lain. */}
          <div
            className="relative"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setMenuEkspor(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setMenuEkspor(false)
            }}
          >
            <button
              type="button"
              onClick={() => setMenuEkspor((buka) => !buka)}
              disabled={!bisaEkspor}
              aria-haspopup="menu"
              aria-expanded={menuEkspor}
              title={bisaEkspor ? undefined : 'Tidak ada data antrian untuk diekspor'}
              className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-slate-50 disabled:opacity-50"
            >
              Export Excel/CSV
            </button>
            {menuEkspor && (
              <div
                role="menu"
                className="kotak-timbul absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-xl p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.18)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => pilih('xlsx')}
                  className="interaksi-rs block w-full rounded-lg px-3 py-2 text-left text-sm font-bold text-slate-700 hover:bg-emerald-50 hover:text-[#0D631B]"
                >
                  Excel (.xlsx)
                  <span className="block text-xs font-medium text-slate-500">Rapi per kolom di Excel</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => pilih('csv')}
                  className="interaksi-rs block w-full rounded-lg px-3 py-2 text-left text-sm font-bold text-slate-700 hover:bg-emerald-50 hover:text-[#0D631B]"
                >
                  CSV (.csv)
                  <span className="block text-xs font-medium text-slate-500">Untuk aplikasi pengolah data lain</span>
                </button>
              </div>
            )}
          </div>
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
            title="Memanggil antrian menunggu paling awal dari semua poli ke loket Anda"
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:opacity-50"
          >
            {calling ? 'Memanggil...' : '+ Panggil Antrian'}
          </button>
        </div>
      </div>
    </div>
  )
}
