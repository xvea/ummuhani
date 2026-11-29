'use client'

export default function ActiveTicketHeaderBar({ activeTicket, loketLabel }) {
  return (
    <div className="kotak-timbul flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <span className="flex items-center gap-2 font-extrabold tracking-wide text-[#0D631B] uppercase">
          <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
          PENDAFTARAN RAWAT JALAN AKTIF
        </span>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-amber-300 bg-amber-50 px-3.5 py-2 text-sm">
        <span className="font-semibold text-amber-800">Tiket yang sedang dilayani:</span>
        <span className="text-base font-black text-amber-900 tabular-nums">{activeTicket?.tiketreg || '---'}</span>
        <span className="rounded-lg bg-amber-200/70 px-2 py-0.5 text-sm font-extrabold text-amber-900">
          {loketLabel || 'Loket 01'}
        </span>
      </div>
    </div>
  )
}
