'use client'

import { tulisanJadwal } from '@/lib/manajemen-poli'
import { statusKehadiran, TULISAN_STATUS } from '@/lib/jadwal-dokter'

// Daftar dokter per poli beserta jadwal praktik & kuota (hanya Admin yang mengubah – Keputusan 10).
export default function DaftarDokterJadwal({ dokter, onUbahDokter, onTambahJadwal, onUbahJadwal, onHapusJadwal }) {
  if (!dokter.length) {
    return (
      <div className="kotak-timbul rounded-3xl px-6 py-12 text-center text-sm font-semibold text-slate-500">
        Belum ada dokter yang sesuai. Tambahkan dokter dengan tombol &quot;+ Tambah Dokter&quot;.
      </div>
    )
  }
  return (
    <div className="kotak-timbul overflow-hidden rounded-3xl">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-600 uppercase">
            <tr>
              <th className="px-5 py-3.5">Dokter & Spesialisasi</th>
              <th className="px-4 py-3.5">Poliklinik</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Jadwal Praktik & Kuota</th>
              <th className="px-4 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {dokter.map((d) => {
              const status = statusKehadiran(d)
              return (
                <tr key={d.kodedokter} data-dokter={d.kodedokter} className="baris-rs align-top">
                  <td className="px-5 py-3.5">
                    <p className="font-black text-slate-800">{d.namadokter}</p>
                    <p className="text-xs font-semibold text-slate-500">
                      {d.spesialisasi || 'Dokter'} • {d.kodedokter}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-[#0D631B]">{d.poli || 'Tanpa poli'}</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-extrabold ${
                        !d.aktif
                          ? 'bg-slate-200 text-slate-600'
                          : status === 'tidak_hadir'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-[#0D631B]'
                      }`}
                    >
                      {d.aktif ? (status === 'tidak_praktik' ? 'Aktif' : `Aktif · ${TULISAN_STATUS[status]} hari ini`) : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {d.jadwal.length === 0 && <span className="text-xs font-semibold text-amber-700">Belum ada jadwal praktik</span>}
                      {d.jadwal.map((j) => (
                        <span key={j.id} data-jadwal={j.id} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white py-0.5 pr-1 pl-2.5 text-xs font-bold text-slate-700">
                          {tulisanJadwal(j)} · {j.kuota ? `${j.kuota} pasien` : 'tanpa batas'}
                          <button type="button" aria-label={`Ubah jadwal ${tulisanJadwal(j)}`} onClick={() => onUbahJadwal(d, j)} className="interaksi-rs rounded px-1.5 text-sky-700 hover:bg-sky-50">
                            Ubah
                          </button>
                          <button type="button" aria-label={`Hapus jadwal ${tulisanJadwal(j)}`} onClick={() => onHapusJadwal(d, j)} className="interaksi-rs rounded px-1.5 text-red-700 hover:bg-red-50">
                            Hapus
                          </button>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <button type="button" onClick={() => onTambahJadwal(d)} className="interaksi-rs mr-2 rounded-lg border-[1.5px] border-[#0D631B] bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-[#0D631B] hover:bg-emerald-100">
                      + Jadwal
                    </button>
                    <button type="button" onClick={() => onUbahDokter(d)} className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-sky-50">
                      Ubah Dokter
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
