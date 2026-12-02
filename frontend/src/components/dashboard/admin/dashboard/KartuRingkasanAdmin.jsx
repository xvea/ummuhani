'use client'

import { formatDurasi } from '@/lib/admin-dashboard'

// Empat kartu ringkasan hari ini (Figma Dashboard Admin). `ringkas` null = data belum dimuat → '–'.
export default function KartuRingkasanAdmin({ ringkas }) {
  const a = (nilai) => (ringkas ? nilai : '–')
  const kartu = [
    {
      label: 'TOTAL ANTRIAN TERBIT',
      nilai: a(ringkas?.total),
      sub: 'Tiket dari Kiosk hari ini',
      warna: 'text-slate-800',
      timbul: 'timbul-abu',
    },
    {
      label: 'SELESAI DI LOKET',
      nilai: a(ringkas?.selesai),
      sub: ringkas ? `${ringkas.persenSelesai}% dari tiket terbit` : 'Data belum dimuat',
      warna: 'text-[#0D631B]',
      timbul: 'timbul-hijau',
    },
    {
      label: 'ANTRIAN MENUNGGU',
      nilai: a(ringkas?.menunggu),
      sub: ringkas ? `Rata-rata tunggu: ${formatDurasi(ringkas.rataTunggu)}` : 'Data belum dimuat',
      warna: 'text-amber-700',
      timbul: 'timbul-amber',
    },
    {
      label: 'DILEWATI / BATAL',
      nilai: a(ringkas ? ringkas.dilewati + ringkas.batal : null),
      sub: ringkas ? `${ringkas.dilewati} dilewati · ${ringkas.batal} batal (${ringkas.persenDilewatiBatal}%)` : 'Data belum dimuat',
      warna: 'text-red-700',
      timbul: 'timbul-merah',
    },
  ]
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
      {kartu.map((k) => (
        <div key={k.label} data-kartu={k.label} className={`kotak-timbul ${k.timbul} rounded-2xl p-5`}>
          <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">{k.label}</span>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={`text-4xl font-black tabular-nums ${k.warna}`}>{k.nilai}</span>
            <span className="text-sm font-semibold text-slate-600">Pasien</span>
          </div>
          <p className="mt-1.5 text-sm font-semibold text-slate-600">{k.sub}</p>
        </div>
      ))}
    </div>
  )
}
