'use client'

import IkonPoli from '@/components/kiosk/IkonPoli'

// Tabel Manajemen Poliklinik (Figma): urutan Kiosk (↑/↓), status Buka/Tutup, tiket hari ini vs kuota, ubah & hapus.
export default function TabelPoli({ polies, perPoli, dokterPerPoli, sibuk, bisaGeser, onBukaTutup, onGeser, onUbah, onHapus }) {
  if (!polies.length) {
    return (
      <div className="kotak-timbul rounded-3xl px-6 py-12 text-center text-sm font-semibold text-slate-500">
        Tidak ada poliklinik yang sesuai dengan pencarian.
      </div>
    )
  }
  return (
    <div className="kotak-timbul overflow-hidden rounded-3xl">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1080px] text-left text-sm">
          <thead className="border-b-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-600 uppercase">
            <tr>
              <th className="px-4 py-3.5">Urutan Kiosk</th>
              <th className="px-4 py-3.5">Kode</th>
              <th className="px-4 py-3.5">Nama Poliklinik & Deskripsi</th>
              <th className="px-4 py-3.5">Status Loket</th>
              <th className="px-4 py-3.5 text-center">Total Terbit</th>
              <th className="px-4 py-3.5 text-center">Selesai</th>
              <th className="px-4 py-3.5 text-center">Menunggu</th>
              <th className="px-4 py-3.5 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {polies.map((p, i) => {
              const buka = p.aktifonline === 1
              const hitung = perPoli[p.kode_poli] || { total: 0, selesai: 0, menunggu: 0 }
              const dokter = dokterPerPoli[p.kode_poli] || []
              const sedang = sibuk === p.kode_poli
              return (
                <tr key={p.kode_poli} data-poli={p.kode_poli} className={`baris-rs ${buka ? '' : 'bg-slate-50/70'}`}>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-6 text-center text-base font-black text-slate-700 tabular-nums">{p.urutan}</span>
                      <button
                        type="button"
                        aria-label={`Naikkan ${p.poli}`}
                        disabled={!bisaGeser || i === 0 || Boolean(sibuk)}
                        onClick={() => onGeser(p.kode_poli, -1)}
                        className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-2 py-0.5 text-xs font-black text-slate-600 disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Turunkan ${p.poli}`}
                        disabled={!bisaGeser || i === polies.length - 1 || Boolean(sibuk)}
                        onClick={() => onGeser(p.kode_poli, 1)}
                        className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-2 py-0.5 text-xs font-black text-slate-600 disabled:opacity-30"
                      >
                        ↓
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-lg bg-sky-50 px-2.5 py-1 font-mono text-xs font-bold text-sky-800">{p.kode_poli}</span>
                    <span className="mt-1 block text-xs font-semibold text-slate-500">Huruf {p.huruf_antrian}</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-start gap-3">
                      <IkonPoli namaPoli={p.poli} ikon={p.ikon} aktif={buka} className="h-10 w-10" />
                      <div className="min-w-0">
                        <p className="text-base font-black text-slate-800">{p.poli}</p>
                        {p.deskripsi && <p className="truncate text-xs text-slate-600">{p.deskripsi}</p>}
                        <p className="mt-0.5 text-xs font-semibold text-[#0D631B]">
                          {dokter.length ? dokter.join(', ') : 'Belum ada dokter'}
                          {p.lokasi ? <span className="text-slate-500"> · {p.lokasi}</span> : null}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={buka}
                      aria-label={`Status ${p.poli}`}
                      disabled={sedang}
                      onClick={() => onBukaTutup(p)}
                      className={`interaksi-rs inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-extrabold disabled:opacity-60 ${
                        buka ? 'bg-emerald-100 text-[#0D631B]' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${buka ? 'bg-[#0D631B]' : 'bg-slate-500'}`} />
                      {sedang ? 'Menyimpan...' : buka ? 'Buka' : 'Tutup'}
                    </button>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span className="block text-lg font-black text-slate-800 tabular-nums">{hitung.total}</span>
                    <span className="text-xs font-semibold text-slate-500">{p.kuota ? `Kuota: ${p.kuota}` : 'Tanpa batas'}</span>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 font-black text-[#0D631B] tabular-nums">{hitung.selesai}</span>
                  </td>
                  <td className="px-4 py-3.5 text-center">
                    <span className="rounded-full bg-amber-100 px-3 py-1 font-black text-amber-800 tabular-nums">{hitung.menunggu}</span>
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onUbah(p)}
                      className="interaksi-rs mr-2 rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-sky-50"
                    >
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => onHapus(p)}
                      className="interaksi-rs rounded-lg border-[1.5px] border-red-200 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-700 hover:bg-red-100"
                    >
                      Hapus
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
