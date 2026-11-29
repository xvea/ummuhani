'use client'

import Link from 'next/link'

export default function DoctorScheduleTable({ items, viewMode, onTogglePresence }) {
  const presentCount = items.filter((d) => d.hadir).length
  const absentCount = items.length - presentCount

  return (
    <div className="overflow-hidden kotak-timbul rounded-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-slate-200 px-6 py-4">
        <div>
          <h2 className="text-base font-black text-slate-800">Tabel Jadwal Praktik & Kehadiran Dokter</h2>
          <p className="text-sm text-slate-600">
            Status kehadiran dokter, jam praktik, dan kuota pasien hari ini
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-extrabold">
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-[#0D631B]">• {presentCount} Hadir</span>
          <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">• {absentCount} Tidak Hadir</span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-10 text-center text-xs font-semibold text-slate-500">
          Tidak ada jadwal dokter yang sesuai dengan filter.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((doc) => {
            const pct = doc.kuota > 0 ? Math.min(100, Math.round((doc.terpakai / doc.kuota) * 100)) : 0
            return (
              <div key={doc.id} className="kotak-timbul rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-800">{doc.nama}</p>
                    <p className="text-xs font-semibold text-slate-500">
                      {doc.spesialis} • {doc.kode}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-[#0D631B]">
                    {doc.namaPoli}
                  </span>
                </div>
                <p className="mt-3 text-xs font-semibold text-slate-600">{doc.jamPraktik}</p>
                <div className="mt-3">
                  <div className="flex justify-between text-xs font-bold text-slate-600">
                    <span>
                      {doc.terpakai}/{doc.kuota} Pasien
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className="h-full rounded-full bg-[#0D631B]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onTogglePresence(doc.id)}
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      doc.hadir ? 'bg-[#0D631B] text-white' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {doc.hadir ? 'Hadir' : 'Tidak Hadir'}
                  </button>
                  <Link
                    href="/dashboard/petugas/antrian"
                    className="text-xs font-extrabold text-sky-700 hover:underline"
                  >
                    Lihat Antrian →
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3.5">Dokter & Spesialisasi</th>
                <th className="px-4 py-3.5">Poliklinik</th>
                <th className="px-4 py-3.5">Jam Operasional Poli</th>
                <th className="px-4 py-3.5">Jadwal Praktik Dokter</th>
                <th className="px-4 py-3.5">Status Kehadiran</th>
                <th className="px-4 py-3.5">Kapasitas Kuota</th>
                <th className="px-4 py-3.5">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((doc) => {
                const pct = doc.kuota > 0 ? Math.min(100, Math.round((doc.terpakai / doc.kuota) * 100)) : 0
                return (
                  <tr key={doc.id} className="baris-rs transition hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-black text-slate-800">{doc.nama}</p>
                      <p className="text-xs font-semibold text-slate-500">
                        {doc.spesialis} • {doc.kode}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-[#0D631B]">
                        {doc.namaPoli}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-700">
                      <span className="block">{doc.jamOperasional}</span>
                      <span className="text-xs text-slate-500">Operasional {doc.namaPoli}</span>
                    </td>
                    <td className="px-4 py-3.5 font-bold text-[#0D631B]">
                      <span className="block">{doc.jamPraktik}</span>
                      <span className="text-xs font-semibold text-slate-500">{doc.hariLabel}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={doc.hadir}
                        onClick={() => onTogglePresence(doc.id)}
                        className="flex items-center gap-2 font-extrabold"
                      >
                        <span
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
                            doc.hadir ? 'bg-[#0D631B]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition ${
                              doc.hadir ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </span>
                        <span className={doc.hadir ? 'text-[#0D631B]' : 'text-red-600'}>
                          {doc.hadir ? 'Hadir' : 'Tidak Hadir'}
                        </span>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="w-36">
                        <div className="flex justify-between text-xs font-bold text-slate-700">
                          <span>
                            {doc.terpakai}/{doc.kuota} Pasien
                          </span>
                          <span className={pct >= 85 ? 'text-amber-700' : 'text-[#0D631B]'}>{pct}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${pct >= 85 ? 'bg-amber-500' : 'bg-[#0D631B]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        href="/dashboard/petugas/antrian"
                        className="interaksi-rs inline-flex rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-emerald-50 hover:text-[#0D631B]"
                      >
                        Antrian
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
