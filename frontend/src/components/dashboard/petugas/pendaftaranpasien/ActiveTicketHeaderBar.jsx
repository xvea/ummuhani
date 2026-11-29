'use client'

export default function ActiveTicketHeaderBar({ activeTicket, loketLabel }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white bg-white/95 px-5 py-3.5 shadow-sm">
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <span className="flex items-center gap-2 font-extrabold tracking-wide text-[#0D631B] uppercase">
          <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
          PENDAFTARAN RAWAT JALAN AKTIF
        </span>
        <span className="hidden h-4 w-px bg-slate-200 sm:inline-block" />
        <span className="flex items-center gap-1.5 font-semibold text-sky-800">
          Bridging PCare BPJS & SatuSehat Terkoneksi
        </span>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs">
        <span className="font-semibold text-amber-800">Tiket Pelayanan Aktif:</span>
        <span className="text-sm font-black text-amber-900 tabular-nums">{activeTicket?.tiketreg || '---'}</span>
        <span className="rounded-lg bg-amber-200/70 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
          {loketLabel || 'Loket 01'}
        </span>
      </div>
    </div>
  )
}
