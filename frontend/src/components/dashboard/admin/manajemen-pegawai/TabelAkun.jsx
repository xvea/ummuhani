'use client'

import { formatLoket } from '@/components/dashboard/menu'
import { inisial, tulisanTerakhirLogin } from '@/lib/manajemen-pegawai'

// Tabel akun (Figma Manajemen Pegawai). Akun Admin hanya ditampilkan; aksi hanya untuk petugas loket.
export default function TabelAkun({ akun, loginSaya, sibuk, onUbah, onAktif, onHapus }) {
  if (!akun.length) {
    return (
      <div className="kotak-timbul rounded-3xl px-6 py-12 text-center text-sm font-semibold text-slate-500">
        Tidak ada akun yang sesuai dengan pencarian atau filter.
      </div>
    )
  }
  return (
    <div className="kotak-timbul overflow-hidden rounded-3xl">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1060px] text-left text-sm">
          <thead className="border-b-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-600 uppercase">
            <tr>
              <th className="px-5 py-3.5">Petugas & Nama Lengkap</th>
              <th className="px-4 py-3.5">NIP</th>
              <th className="px-4 py-3.5">Username</th>
              <th className="px-4 py-3.5">Loket Penugasan</th>
              <th className="px-4 py-3.5">Status Akun</th>
              <th className="px-4 py-3.5">Terakhir Login</th>
              <th className="px-4 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {akun.map((a) => {
              const admin = a.grupuser === 'admin'
              const aktif = a.aktif === 1
              const riwayat = Number(a.jumlah_layanan) || 0
              return (
                <tr key={a.login} data-akun={a.login} className={`baris-rs ${aktif ? '' : 'bg-slate-50/70'}`}>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                          admin ? 'bg-sky-100 text-sky-800' : aktif ? 'bg-emerald-100 text-[#0D631B]' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {inisial(a.namalengkap)}
                      </span>
                      <div className="min-w-0">
                        <p className="font-black text-slate-800">{a.namalengkap}</p>
                        <p className={`text-xs font-semibold ${admin ? 'text-sky-700' : 'text-slate-500'}`}>
                          {admin ? 'Administrator' : 'Petugas Loket'}
                          {a.login === loginSaya ? ' · Akun Anda' : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs font-bold text-slate-700">{a.nip || '–'}</td>
                  <td className="px-4 py-3.5 font-semibold text-sky-800">@{a.login}</td>
                  <td className="px-4 py-3.5">
                    {admin ? (
                      <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800">Panel Admin</span>
                    ) : a.loket ? (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#0D631B]">{formatLoket(a.loket)}</span>
                    ) : (
                      <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">Belum ditugaskan</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${aktif ? 'bg-emerald-100 text-[#0D631B]' : 'bg-slate-200 text-slate-600'}`}>
                      <span className={`h-2 w-2 rounded-full ${aktif ? 'bg-[#0D631B]' : 'bg-slate-500'}`} />
                      {aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                    {tulisanTerakhirLogin(a.terakhir_login)}
                    {!admin && <span className="block text-slate-500">{riwayat} antrian dilayani</span>}
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    {admin ? (
                      <span className="text-xs font-semibold text-slate-500">Dikelola di server</span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onUbah(a)}
                          className="interaksi-rs mr-1.5 rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-sky-50"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          disabled={sibuk === a.login}
                          onClick={() => onAktif(a)}
                          className={`interaksi-rs mr-1.5 rounded-lg border-[1.5px] px-3 py-1.5 text-xs font-extrabold disabled:opacity-60 ${
                            aktif ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100' : 'border-emerald-300 bg-emerald-50 text-[#0D631B] hover:bg-emerald-100'
                          }`}
                        >
                          {sibuk === a.login ? 'Menyimpan...' : aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onHapus(a)}
                          disabled={riwayat > 0}
                          title={riwayat > 0 ? `Sudah melayani ${riwayat} antrian; nonaktifkan saja agar riwayat rekap tetap lengkap` : undefined}
                          className="interaksi-rs rounded-lg border-[1.5px] border-red-200 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Hapus
                        </button>
                      </>
                    )}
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
