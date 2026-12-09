'use client'

import { formatLoket } from '@/components/dashboard/menu'

// Status operasional poli yang buka: nomor yang sedang dilayani di loket, sisa menunggu, dan dokter hadir hari ini.
export default function StatusOperasionalPoli({ status }) {
  return (
    <div className="kotak-timbul rounded-3xl p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-800">Status Operasional Poli</h2>
          <p className="text-sm text-slate-600">Nomor yang sedang dilayani di loket saat ini</p>
        </div>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-[#0D631B]">
          • {status.length} Buka
        </span>
      </div>
      {status.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-slate-100 px-4 py-8 text-center text-sm font-semibold text-slate-500">
          Semua poli sedang tutup. Buka poli di menu Manajemen Poli.
        </p>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {status.map((s) => (
            <div key={s.kode_poli} data-status-poli={s.kode_poli} className="rounded-2xl border-[1.5px] border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-bold text-slate-700">{s.nama}</span>
                {s.loket ? (
                  <span className="shrink-0 rounded-md bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-800">
                    {formatLoket(s.loket).toUpperCase()}
                  </span>
                ) : null}
              </div>
              <div className="mt-2 flex items-end justify-between gap-2">
                <span className={`text-3xl font-black tabular-nums ${s.nomor ? 'text-[#0D631B]' : 'text-slate-400'}`}>
                  {s.nomor || '---'}
                </span>
                <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">Menunggu: {s.menunggu}</span>
              </div>
              <p className="mt-2 truncate text-xs font-semibold text-slate-500">
                {s.dokter.length ? s.dokter.join(', ') : 'Dokter jaga poliklinik'}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
