'use client'

export default function StatistikAntrian({ stats }) {
  const cards = [
    {
      label: 'TOTAL HARI INI',
      value: stats.total,
      unit: 'Pasien',
      sub: 'Seluruh tiket terdaftar',
      color: 'text-slate-800',
      timbul: 'timbul-abu',
    },
    {
      label: 'SEDANG DILAYANI',
      value: stats.called,
      unit: 'Pasien',
      sub: 'Aktif di loket / poli',
      color: 'text-sky-700',
      timbul: 'timbul-biru',
    },
    {
      label: 'MENUNGGU ANTRIAN',
      value: stats.waiting,
      unit: 'Pasien',
      sub: 'Dalam antrean aktif',
      color: 'text-amber-700',
      timbul: 'timbul-amber',
    },
    {
      label: 'SELESAI BEROBAT',
      value: stats.done,
      unit: 'Pasien',
      sub: stats.total > 0 ? `${Math.round((stats.done / stats.total) * 100)}% dari total hari ini` : '0% selesai',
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
