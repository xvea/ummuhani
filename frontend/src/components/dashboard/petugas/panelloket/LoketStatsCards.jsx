'use client'

export default function LoketStatsCards({ stats }) {
  const cards = [
    {
      label: 'TOTAL HARI INI',
      value: stats.total,
      unit: 'Pasien',
      sub: 'Antrian terdaftar hari ini',
      color: 'text-slate-800',
      badgeBg: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'MENUNGGU ANTRIAN',
      value: stats.waiting,
      unit: 'Pasien',
      sub: 'Siap dipanggil di loket',
      color: 'text-amber-700',
      badgeBg: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'SELESAI DILAYANI',
      value: stats.done,
      unit: 'Pasien',
      sub: stats.total > 0 ? `${Math.round((stats.done / stats.total) * 100)}% selesai hari ini` : '0% selesai hari ini',
      color: 'text-[#0D631B]',
      badgeBg: 'bg-emerald-50 text-[#0D631B]',
    },
    {
      label: 'DILEWATI / BATAL',
      value: stats.skipped,
      unit: 'Pasien',
      sub: 'Bisa dipanggil kembali',
      color: 'text-red-700',
      badgeBg: 'bg-red-50 text-red-700',
    },
    {
      label: 'RATA PELAYANAN',
      value: stats.avgServiceLabel,
      unit: 'Mnt / Pasien',
      sub: 'Standar target < 05:00',
      color: 'text-sky-700',
      badgeBg: 'bg-sky-50 text-sky-700',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className="flex flex-col justify-between rounded-2xl border border-white bg-white/95 p-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">{card.label}</span>
            <span className={`h-2.5 w-2.5 rounded-full ${card.badgeBg.split(' ')[0]}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={`text-2xl font-black tracking-tight tabular-nums ${card.color}`}>{card.value}</span>
            <span className="text-xs font-semibold text-slate-400">{card.unit}</span>
          </div>
          <p className="mt-2 text-[11px] font-semibold text-slate-500">{card.sub}</p>
        </div>
      ))}
    </div>
  )
}
