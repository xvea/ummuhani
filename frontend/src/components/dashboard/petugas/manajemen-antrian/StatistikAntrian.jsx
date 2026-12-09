'use client'

// `stats` null = data belum/tidak dapat dimuat: angka ditampilkan '–', bukan 0.
// `hariIni` false = petugas melihat tanggal lain, label tidak menyebut "hari ini".
export default function StatistikAntrian({ stats, hariIni = true }) {
  const kosong = !stats
  const angka = (nilai) => (kosong ? '–' : nilai)
  const cards = [
    {
      label: hariIni ? 'TOTAL HARI INI' : 'TOTAL TANGGAL INI',
      value: angka(stats?.total),
      unit: 'Pasien',
      sub: 'Seluruh tiket dari Kiosk',
      color: 'text-slate-800',
      timbul: 'timbul-abu',
    },
    {
      label: 'SEDANG DILAYANI',
      value: angka(stats?.called),
      unit: 'Pasien',
      sub: 'Dipanggil ke loket',
      color: 'text-sky-700',
      timbul: 'timbul-biru',
    },
    {
      label: 'MENUNGGU ANTRIAN',
      value: angka(stats?.waiting),
      unit: 'Pasien',
      sub: 'Dalam antrean aktif',
      color: 'text-amber-700',
      timbul: 'timbul-amber',
    },
    {
      label: 'SELESAI DI LOKET',
      value: angka(stats?.done),
      unit: 'Pasien',
      sub: kosong
        ? 'Data belum dimuat'
        : stats.total > 0
          ? `${Math.round((stats.done / stats.total) * 100)}% dari total ${hariIni ? 'hari ini' : 'tanggal ini'}`
          : '0% selesai',
      color: 'text-[#0D631B]',
      timbul: 'timbul-hijau',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {cards.map((card) => (
        <div key={card.label} data-kartu={card.label} className={`kotak-timbul rounded-2xl p-4 ${card.timbul}`}>
          <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">{card.label}</span>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={`text-3xl font-black tabular-nums ${card.color}`}>{card.value}</span>
            <span className="text-sm font-semibold text-slate-600">{card.unit}</span>
          </div>
          <p className="mt-1.5 text-sm font-semibold text-slate-600">{card.sub}</p>
        </div>
      ))}
    </div>
  )
}
