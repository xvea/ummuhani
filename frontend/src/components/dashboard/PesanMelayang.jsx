'use client'

import PesanSementara from '@/components/PesanSementara'

const GAYA = {
  hijau: { kotak: 'timbul-hijau', ikon: 'bg-emerald-100 text-[#0D631B]' },
  amber: { kotak: 'timbul-amber', ikon: 'bg-amber-100 text-amber-800' },
}

// Pesan hasil aksi yang melayang di kanan atas (terlihat di mana pun halaman digulir) lalu hilang sendiri.
// `pesan` = { id, judul, detail, jenis: 'hijau' | 'amber' }.
export default function PesanMelayang({ pesan, onTutup, durasi = 5000 }) {
  if (!pesan) return null
  const gaya = GAYA[pesan.jenis] || GAYA.hijau
  return (
    <PesanSementara
      key={pesan.id}
      durasi={durasi}
      onTutup={onTutup}
      className="fixed top-20 right-8 z-40 w-[26rem] max-w-[calc(100vw-4rem)]"
    >
      {(tutup) => (
        <div
          data-pesan={pesan.jenis || 'hijau'}
          className={`kotak-timbul ${gaya.kotak} flex items-start gap-3 rounded-2xl px-4 py-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.22)]`}
        >
          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${gaya.ikon}`}>
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M5 13l4 4L19 7" />
            </svg>
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-extrabold text-slate-800">{pesan.judul}</p>
            {pesan.detail && <p className="mt-0.5 text-slate-700">{pesan.detail}</p>}
          </div>
          <button
            type="button"
            onClick={tutup}
            aria-label="Tutup pesan"
            className="rounded-lg p-1 text-slate-500 transition hover:bg-white/60 hover:text-slate-700"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}
    </PesanSementara>
  )
}
