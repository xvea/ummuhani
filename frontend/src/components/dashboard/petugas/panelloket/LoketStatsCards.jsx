'use client'

import { formatMenitDetik } from '@/lib/pelayanan'

// Lima kartu ringkasan Panel Loket. Setiap kartu punya warna latar sendiri (kotak timbul) agar mudah dibedakan:
// Menunggu = kuning/jingga, Dilewati = merah (U11), Selesai = hijau, Rata Pelayanan = biru atau merah bila melewati target.
export default function LoketStatsCards({ stats }) {
  const rata = stats.rataPelayanan
  const target = formatMenitDetik(stats.targetPelayananDetik)
  const melewatiTarget = rata.detik !== null && rata.detik > stats.targetPelayananDetik

  const cards = [
    {
      label: 'TOTAL HARI INI',
      value: stats.total,
      unit: 'Pasien',
      sub: 'Antrian terdaftar hari ini',
      color: 'text-slate-800',
      timbul: '',
      dot: 'bg-slate-500',
    },
    {
      label: 'MENUNGGU ANTRIAN',
      value: stats.waiting,
      unit: 'Pasien',
      sub: 'Siap dipanggil di loket',
      color: 'text-amber-700',
      timbul: 'timbul-amber',
      dot: 'bg-amber-500',
    },
    {
      label: 'SELESAI DILAYANI',
      value: stats.done,
      unit: 'Pasien',
      sub: stats.total > 0 ? `${Math.round((stats.done / stats.total) * 100)}% selesai hari ini` : '0% selesai hari ini',
      color: 'text-emerald-700',
      timbul: 'timbul-hijau',
      dot: 'bg-emerald-600',
    },
    {
      label: 'DILEWATI / BATAL',
      value: stats.skipped + (stats.batal || 0),
      unit: 'Pasien',
      // Keputusan 21: nomor Dilewati kembali ke antrean / bisa dipanggil langsung; Batal = sudah melewati batas lewati.
      sub: `${stats.skipped} bisa dipanggil kembali · ${stats.batal || 0} batal`,
      color: 'text-red-700',
      timbul: 'timbul-merah',
      dot: 'bg-red-600',
    },
    {
      label: 'RATA PELAYANAN',
      value: rata.label,
      unit: 'Mnt / Pasien',
      sub:
        rata.detik === null
          ? `Belum ada pasien selesai · Target < ${target}`
          : melewatiTarget
            ? `Melewati target ${target}`
            : `Sesuai target < ${target}`,
      color: melewatiTarget ? 'text-red-700' : 'text-sky-700',
      timbul: melewatiTarget ? 'timbul-merah' : 'timbul-biru',
      dot: melewatiTarget ? 'bg-red-600' : 'bg-sky-600',
      penanda: melewatiTarget ? 'melewati-target' : 'sesuai-target',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.label}
          data-kartu={card.label}
          data-target={card.penanda}
          className={`kotak-timbul ${card.timbul} flex flex-col justify-between rounded-2xl p-4`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">{card.label}</span>
            <span className={`h-2.5 w-2.5 rounded-full ${card.dot}`} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className={`text-3xl font-black tracking-tight tabular-nums ${card.color}`}>{card.value}</span>
            <span className="text-sm font-semibold text-slate-600">{card.unit}</span>
          </div>
          <p className={`mt-2 text-xs font-semibold ${melewatiTarget && card.penanda ? 'text-red-700' : 'text-slate-600'}`}>
            {card.sub}
          </p>
        </div>
      ))}
    </div>
  )
}
