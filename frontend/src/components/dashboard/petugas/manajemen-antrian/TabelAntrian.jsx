'use client'

import { formatLoket } from '@/components/dashboard/menu'
import { tulisanDokter, tulisanPasien } from '@/lib/manajemen-antrian'

const STATUS_BADGE = {
  called: { label: 'SEDANG DILAYANI', cls: 'bg-sky-100 text-sky-800', codeCls: 'bg-sky-100 text-sky-900' },
  waiting: { label: 'MENUNGGU', cls: 'bg-amber-100 text-amber-800', codeCls: 'bg-amber-100 text-amber-900' },
  done: { label: 'SELESAI', cls: 'bg-emerald-100 text-[#0D631B]', codeCls: 'bg-slate-100 text-slate-700' },
  skipped: { label: 'DILEWATI', cls: 'bg-red-100 text-red-700', codeCls: 'bg-red-100 text-red-800' },
  // Batal (Keputusan 21): sudah melewati batas lewati.
  cancelled: { label: 'BATAL', cls: 'bg-slate-200 text-slate-700', codeCls: 'bg-slate-100 text-slate-500 line-through' },
}

export default function TabelAntrian({ rows, page, totalPages, totalCount, onPageChange, kosongTotal = false }) {
  return (
    <div className="overflow-hidden kotak-timbul rounded-3xl">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3.5">No Antrian</th>
              <th className="px-4 py-3.5">No RM</th>
              <th className="px-4 py-3.5">Nama Pasien</th>
              <th className="px-4 py-3.5">Poli Tujuan</th>
              <th className="px-4 py-3.5">Dokter Pemeriksa</th>
              <th className="px-4 py-3.5">Penjamin</th>
              <th className="px-4 py-3.5">Status Antrian</th>
              <th className="px-4 py-3.5">Waktu Tiket</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center font-semibold text-slate-500">
                  {kosongTotal ? 'Belum ada antrian pada tanggal ini.' : 'Tidak ada data antrian yang sesuai dengan filter.'}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const st = STATUS_BADGE[row.status_pendaftaran] || STATUS_BADGE.waiting
                const isBpjs = (row.jenisantrian || 'Umum').toLowerCase() === 'bpjs'
                return (
                  <tr key={row.tiketreg || row.noindex} className="baris-rs transition hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-lg px-2.5 py-1.5 font-black tabular-nums ${st.codeCls}`}>
                        {row.tiketreg}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-600">{row.norm || '-'}</td>
                    <td className={`px-4 py-3 ${row.pasien?.nama ? 'font-bold text-slate-800' : 'text-xs font-semibold text-slate-500 italic'}`}>
                      {tulisanPasien(row)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-extrabold text-sky-800">{row.poliRef?.poli || row.poli}</span>
                      {row.poliRef?.lokasi && (
                        <span className="block text-xs text-slate-500">{row.poliRef.lokasi}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-600">
                      {tulisanDokter(row)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase ${
                          isBpjs ? 'bg-emerald-50 text-[#0D631B]' : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {isBpjs ? 'BPJS' : 'Umum'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold uppercase ${st.cls}`}>
                        {st.label}
                      </span>
                      {row.loket && ['called', 'done'].includes(row.status_pendaftaran) && (
                        <span className="mt-1 block text-xs font-semibold text-slate-500">{formatLoket(row.loket)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-700 tabular-nums">
                      {row.jamdatang ? `${String(row.jamdatang).slice(0, 5)} WIB` : '--:-- WIB'}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-slate-200 px-5 py-3.5 text-xs text-slate-500">
        <span>
          Menampilkan <strong>{rows.length}</strong> dari <strong>{totalCount}</strong> antrian
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            ‹ Sebelumnya
          </button>
          <span className="rounded-lg bg-[#0D631B] px-3 py-1 font-extrabold text-white">
            {page} / {Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1 font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
          >
            Selanjutnya ›
          </button>
        </div>
      </div>
    </div>
  )
}
