'use client'

import Link from 'next/link'
import {
  bisaUbahKehadiran,
  kuotaHari,
  kuotaPoliHariIni,
  NAMA_HARI,
  ringkasanKehadiran,
  sesiHari,
  statusKehadiran,
  tulisanHariPraktik,
  tulisanJam,
  TULISAN_STATUS,
} from '@/lib/jadwal-dokter'

// Sakelar Hadir/Tidak Hadir hanya untuk dokter aktif yang praktik hari ini; dokter lain diberi keterangan.
function SakelarKehadiran({ dokter, menyimpan, onUbah }) {
  const status = statusKehadiran(dokter)
  if (!bisaUbahKehadiran(dokter)) {
    return (
      <span
        data-status-dokter={status}
        className={`inline-flex rounded-full px-3 py-1 text-xs font-extrabold ${
          status === 'nonaktif' ? 'bg-slate-200 text-slate-600' : 'bg-slate-100 text-slate-500'
        }`}
      >
        {TULISAN_STATUS[status]}
      </span>
    )
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dokter.hadir}
      aria-label={`Kehadiran ${dokter.namadokter}`}
      disabled={menyimpan}
      onClick={() => onUbah(dokter, !dokter.hadir)}
      className="interaksi-rs flex items-center gap-2 rounded-full font-extrabold disabled:cursor-wait disabled:opacity-60"
    >
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
          dokter.hadir ? 'bg-[#0D631B]' : 'bg-amber-500'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition ${
            dokter.hadir ? 'translate-x-5.5' : 'translate-x-1'
          }`}
        />
      </span>
      <span className={dokter.hadir ? 'text-[#0D631B]' : 'text-amber-700'}>
        {menyimpan ? 'Menyimpan...' : dokter.hadir ? 'Hadir' : 'Tidak Hadir'}
      </span>
    </button>
  )
}

function JadwalPraktik({ dokter, hariTampil, hariIni }) {
  const sesi = sesiHari(dokter, hariTampil)
  return (
    <>
      <span className={`block ${sesi.length ? 'font-bold text-[#0D631B]' : 'font-semibold text-slate-500'}`}>
        {tulisanJam(sesi)}
      </span>
      <span className="text-xs font-semibold text-slate-500">
        {hariTampil === hariIni ? 'Hari ini' : NAMA_HARI[hariTampil]} · Praktik {tulisanHariPraktik(dokter)}
      </span>
    </>
  )
}

function Kuota({ dokter, hariTampil, hariIni, poliHariIni }) {
  const kuota = kuotaHari(dokter, hariTampil)
  const adaSesi = sesiHari(dokter, hariTampil).length > 0
  const tiketPoli = hariTampil === hariIni && dokter.praktik_hari_ini ? kuotaPoliHariIni(poliHariIni, dokter.kode_poli) : null
  const pct = tiketPoli?.kuota ? Math.min(100, Math.round((tiketPoli.tiket / tiketPoli.kuota) * 100)) : 0
  return (
    <div className="w-44">
      <p className="text-xs font-bold text-slate-700">
        {adaSesi ? (kuota === null ? 'Kuota jadwal: tanpa batas' : `Kuota jadwal: ${kuota} pasien`) : '–'}
      </p>
      {tiketPoli && (
        <div className="mt-1.5" data-kuota-poli={dokter.kode_poli}>
          <div className="flex justify-between text-xs font-semibold text-slate-600">
            <span>
              Tiket poli hari ini {tiketPoli.tiket}
              {tiketPoli.kuota !== null ? `/${tiketPoli.kuota}` : ''}
            </span>
            {tiketPoli.kuota !== null && <span className={pct >= 85 ? 'text-amber-700' : 'text-[#0D631B]'}>{pct}%</span>}
          </div>
          {tiketPoli.kuota !== null && (
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full ${pct >= 85 ? 'bg-amber-500' : 'bg-[#0D631B]'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function TabelJadwalDokter({
  items,
  semuaDokter = items,
  viewMode,
  hariDipilih,
  hariIni,
  poliHariIni,
  menyimpan,
  onUbahKehadiran,
}) {
  const ringkas = ringkasanKehadiran(semuaDokter)
  // "Semua Hari" menampilkan jam praktik hari ini.
  const hariTampil = hariDipilih || hariIni

  return (
    <div className="overflow-hidden kotak-timbul rounded-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-slate-200 px-6 py-4">
        <div>
          <h2 className="text-base font-black text-slate-800">Tabel Jadwal Praktik & Kehadiran Dokter</h2>
          <p className="text-sm text-slate-600">Status kehadiran dokter, jam praktik, dan kuota pasien hari ini</p>
        </div>

        <div className="flex items-center gap-2 text-xs font-extrabold" data-ringkasan-kehadiran>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-[#0D631B]">• {ringkas.hadir} Hadir</span>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-800">• {ringkas.tidakHadir} Tidak Hadir</span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="p-10 text-center text-sm font-semibold text-slate-500">
          Tidak ada jadwal dokter yang sesuai dengan filter.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((doc) => (
            <div key={doc.kodedokter} data-dokter={doc.kodedokter} className="kotak-timbul rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-slate-800">{doc.namadokter}</p>
                  <p className="text-xs font-semibold text-slate-500">
                    {doc.spesialisasi || 'Dokter'} • {doc.kodedokter}
                  </p>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-[#0D631B]">
                  {doc.poli}
                </span>
              </div>
              <div className="mt-3 text-sm">
                <JadwalPraktik dokter={doc} hariTampil={hariTampil} hariIni={hariIni} />
              </div>
              <div className="mt-3">
                <Kuota dokter={doc} hariTampil={hariTampil} hariIni={hariIni} poliHariIni={poliHariIni} />
              </div>
              <div className="mt-4 flex items-center justify-between">
                <SakelarKehadiran
                  dokter={doc}
                  menyimpan={menyimpan.has(doc.kodedokter)}
                  onUbah={onUbahKehadiran}
                />
                <Link href="/dashboard/petugas/antrian" className="text-xs font-extrabold text-sky-700 hover:underline">
                  Lihat Antrian →
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="border-b-[1.5px] border-slate-300 bg-slate-100 text-xs font-extrabold tracking-wider text-slate-600 uppercase">
              <tr>
                <th className="px-5 py-3.5">Dokter & Spesialisasi</th>
                <th className="px-4 py-3.5">Poliklinik</th>
                <th className="px-4 py-3.5">Jadwal Praktik Dokter</th>
                <th className="px-4 py-3.5">Status Kehadiran</th>
                <th className="px-4 py-3.5">Kapasitas Kuota</th>
                <th className="px-4 py-3.5">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((doc) => (
                <tr key={doc.kodedokter} data-dokter={doc.kodedokter} className="baris-rs transition hover:bg-slate-50">
                  <td className="px-5 py-3.5">
                    <p className="font-black text-slate-800">{doc.namadokter}</p>
                    <p className="text-xs font-semibold text-slate-500">
                      {doc.spesialisasi || 'Dokter'} • {doc.kodedokter}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-[#0D631B]">
                      {doc.poli}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <JadwalPraktik dokter={doc} hariTampil={hariTampil} hariIni={hariIni} />
                  </td>
                  <td className="px-4 py-3.5">
                    <SakelarKehadiran
                      dokter={doc}
                      menyimpan={menyimpan.has(doc.kodedokter)}
                      onUbah={onUbahKehadiran}
                    />
                  </td>
                  <td className="px-4 py-3.5">
                    <Kuota dokter={doc} hariTampil={hariTampil} hariIni={hariIni} poliHariIni={poliHariIni} />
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
