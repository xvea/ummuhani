'use client'

import { useState } from 'react'
import { jamJakarta, LABEL_STATUS, tulisanPasien, tulisanPenjamin } from '@/lib/manajemen-antrian'

const PER_HALAMAN = 5
const WARNA_STATUS = {
  waiting: 'bg-amber-100 text-amber-800',
  called: 'bg-sky-100 text-sky-800',
  done: 'bg-emerald-100 text-[#0D631B]',
  skipped: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-200 text-slate-600',
}

// Tiket terbaru yang terbit di Kiosk (monitoring; Admin tidak memanggil antrian).
export default function TiketTerbaru({ tiket }) {
  const [halaman, setHalaman] = useState(1)
  const jumlahHalaman = Math.max(1, Math.ceil(tiket.length / PER_HALAMAN))
  const aman = Math.min(halaman, jumlahHalaman)
  const baris = tiket.slice((aman - 1) * PER_HALAMAN, aman * PER_HALAMAN)
  return (
    <div className="kotak-timbul overflow-hidden rounded-3xl">
      <div className="px-6 pt-5 pb-3">
        <h2 className="text-lg font-black text-slate-800">Antrian Terbaru Terbit</h2>
        <p className="text-sm text-slate-600">Tiket yang baru diambil di Kiosk, terbaru di atas</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-y-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-600 uppercase">
            <tr>
              <th className="px-6 py-3">No. Tiket</th>
              <th className="px-4 py-3">Nama Pasien</th>
              <th className="px-4 py-3">Tujuan Poliklinik</th>
              <th className="px-4 py-3">Penjamin</th>
              <th className="px-4 py-3">Waktu Cetak</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {baris.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center font-semibold text-slate-500">
                  Belum ada tiket terbit hari ini.
                </td>
              </tr>
            ) : (
              baris.map((r) => (
                <tr key={r.tiketreg} className="baris-rs">
                  <td className="px-6 py-3 text-lg font-black text-[#0D631B] tabular-nums">{r.tiketreg}</td>
                  <td className={`px-4 py-3 ${r.pasien?.nama ? 'font-bold text-slate-800' : 'text-xs text-slate-500 italic'}`}>
                    {tulisanPasien(r)}
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700">{r.poliRef?.poli || r.poli}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-[#0D631B]">{tulisanPenjamin(r)}</span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-700 tabular-nums">
                    {jamJakarta(r.task?.task1) || r.jamdatang || '–'} WIB
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${WARNA_STATUS[r.status_pendaftaran] || ''}`}>
                      {LABEL_STATUS[r.status_pendaftaran] || r.status_pendaftaran}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-slate-200 px-6 py-3 text-xs text-slate-500">
        <span>
          Menampilkan <strong>{baris.length}</strong> dari <strong>{tiket.length}</strong> tiket terbit hari ini
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={aman <= 1}
            onClick={() => setHalaman(aman - 1)}
            className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1 font-bold text-slate-600 disabled:opacity-40"
          >
            ‹ Sebelumnya
          </button>
          <span className="rounded-lg bg-[#0D631B] px-3 py-1 font-extrabold text-white">
            {aman} / {jumlahHalaman}
          </span>
          <button
            type="button"
            disabled={aman >= jumlahHalaman}
            onClick={() => setHalaman(aman + 1)}
            className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1 font-bold text-slate-600 disabled:opacity-40"
          >
            Selanjutnya ›
          </button>
        </div>
      </div>
    </div>
  )
}
