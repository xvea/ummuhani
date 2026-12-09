'use client'

import IkonPoli from '@/components/kiosk/IkonPoli'
import { formatDurasi } from '@/lib/admin-dashboard'

// Volume antrian per poliklinik: batang hijau = selesai di loket, biru = sedang dilayani, kuning = menunggu,
// abu-abu = dilewati/batal (Figma "Volume Antrian Berdasarkan Poliklinik").
export default function VolumeAntrianPoli({ volume }) {
  const tertinggi = volume.find((v) => v.total > 0)
  return (
    <div className="kotak-timbul rounded-3xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-800">Volume Antrian Berdasarkan Poliklinik</h2>
          <p className="text-sm text-slate-600">Jumlah tiket hari ini dan rata-rata tunggu sampai dipanggil ke loket</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#0D631B]" />Selesai</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sky-600" />Dilayani</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Menunggu</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" />Dilewati/Batal</span>
        </div>
      </div>

      {volume.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-slate-100 px-4 py-8 text-center text-sm font-semibold text-slate-500">
          Belum ada poli yang buka dan belum ada tiket hari ini.
        </p>
      ) : (
        <ul className="mt-5 space-y-4">
          {volume.map((v) => (
            <li key={v.kode_poli} data-volume-poli={v.kode_poli}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-bold text-slate-800">
                  <IkonPoli namaPoli={v.nama} ikon={v.ikon} className="h-7 w-7" />
                  <span className="truncate">{v.nama}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-slate-500">
                  Tunggu rata-rata: {formatDurasi(v.rataTunggu)}
                  <span className="ml-3 text-sm font-black text-[#0D631B]">{v.total} Pasien</span>
                </span>
              </div>
              <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                {v.total > 0 && (
                  <>
                    <span className="bg-[#0D631B]" style={{ width: `${(v.selesai / v.total) * 100}%` }} />
                    <span className="bg-sky-600" style={{ width: `${(v.dilayani / v.total) * 100}%` }} />
                    <span className="bg-amber-500" style={{ width: `${(v.menunggu / v.total) * 100}%` }} />
                    <span className="bg-slate-400" style={{ width: `${(v.dilewatiBatal / v.total) * 100}%` }} />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {tertinggi && (
        <p className="mt-5 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-600">
          Beban poli tertinggi: <strong className="text-slate-800">{tertinggi.nama} ({tertinggi.total})</strong>
          {tertinggi.kuota ? (
            <span className="ml-2 text-sky-800">Kuota poli terpakai: {Math.round((tertinggi.total / tertinggi.kuota) * 100)}%</span>
          ) : null}
        </p>
      )}
    </div>
  )
}
