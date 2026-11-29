'use client'

export default function QueueStatsCards({ stats }) {
  const cards = [
    {
      label: 'TOTAL HARI INI',
      value: stats.total,
      unit: 'Pasien',
      sub: 'Seluruh tiket terdaftar',
      color: 'text-slate-800',
      badge: 'bg-emerald-50 text-[#0D631B]',
    },
    {
      label: 'SEDANG DILAYANI',
      value: stats.called,
      unit: 'Pasien',
      sub: 'Aktif di loket / poli',
      color: 'text-sky-700',
      badge: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'MENUNGGU ANTRIAN',
      value: stats.waiting,
      unit: 'Pasien',
      sub: 'Dalam antrean aktif',
      color: 'text-amber-700',
      badge: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'SELESAI BEROBAT',
      value: stats.done,
      unit: 'Pasien',
      sub: stats.total > 0 ? `${Math.round((stats.done / stats.total) * 100)}% dari total hari ini` : '0% selesai',
      color: 'text-[#0D631B]',
      badge: 'bg-emerald-50 text-[#0D631B]',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {cards.map((card) => (
        <div key={card.label} className="rounded-2xl border border-white bg-white/95 p-4 shadow-sm">
          <span className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">{card.label}</span>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={`text-2xl font-black tabular-nums ${card.color}`}>{card.value}</span>
            <span className="text-xs font-semibold text-slate-400">{card.unit}</span>
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-slate-500">{card.sub}</p>
        </div>
      ))}
    </div>
  )
}
