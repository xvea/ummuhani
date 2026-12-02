'use client'

import { durasiRingkas, jamWibDetik, tanggalPendek, tulisanPetugas, tulisanStatus } from '@/lib/rekap-admin'

const WARNA = {
  waiting: 'bg-amber-100 text-amber-800',
  called: 'bg-sky-100 text-sky-800',
  done: 'bg-emerald-100 text-[#0D631B]',
  skipped: 'bg-red-100 text-red-700',
  cancelled: 'bg-slate-200 text-slate-600',
}

// Data log antrian pasien (Figma Rekapitulasi). Waktu tunggu melewati target ditandai kuning.
export default function TabelRekap({ baris, tampilTanggal, targetTungguDetik }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1180px] text-left text-sm">
        <thead className="border-y-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-500 uppercase">
          <tr>
            <th className="px-5 py-3">No. Antrian</th>
            <th className="px-4 py-3">Poliklinik Tujuan</th>
            <th className="px-4 py-3">Pasien / No. RM</th>
            <th className="px-4 py-3">Status Akhir</th>
            <th className="px-4 py-3">Cetak Tiket</th>
            <th className="px-4 py-3">Panggil Loket</th>
            <th className="px-4 py-3">Waktu Tunggu</th>
            <th className="px-4 py-3">Durasi Layanan</th>
            <th className="px-4 py-3">Petugas Loket</th>
          </tr>
        </thead>
        <tbody>
          {baris.length === 0 ? (
            <tr>
              <td colSpan={9} className="px-6 py-12 text-center font-semibold text-slate-500">
                Tidak ada data antrian untuk filter ini. Ubah tanggal atau poliklinik lalu tekan Cari Data.
              </td>
            </tr>
          ) : (
            baris.map((r) => {
              const lama = targetTungguDetik && Number(r.durasi_tunggu_detik) > targetTungguDetik
              return (
                <tr key={`${r.tanggalberobat}-${r.tiketreg}`} data-rekap={r.tiketreg} className="baris-rs">
                  <td className="px-5 py-3">
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-base font-black text-[#0D631B] tabular-nums">{r.tiketreg}</span>
                    {tampilTanggal && <span className="mt-1 block text-xs font-semibold text-slate-500">{tanggalPendek(r.tanggalberobat)}</span>}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-800">{r.nama_poli || r.poli}</td>
                  <td className="px-4 py-3">
                    <span className={`block ${r.nama_pasien ? 'font-bold text-slate-800' : 'text-xs text-slate-500 italic'}`}>{r.nama_pasien || 'Belum didaftarkan'}</span>
                    {r.norm && <span className="font-mono text-xs text-slate-500">RM {r.norm}</span>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${WARNA[r.status_pendaftaran] || ''}`}>{tulisanStatus(r)}</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{jamWibDetik(r.task1)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{jamWibDetik(r.task2 || r.waktu_dipanggil)}</td>
                  <td className={`px-4 py-3 font-bold tabular-nums ${lama ? 'text-amber-700' : 'text-[#0D631B]'}`}>{durasiRingkas(r.durasi_tunggu_detik)}</td>
                  <td className="px-4 py-3 font-bold text-slate-700 tabular-nums">{r.status_pendaftaran === 'done' ? durasiRingkas(r.durasi_pelayanan_detik) : '–'}</td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-700">{tulisanPetugas(r)}</td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
