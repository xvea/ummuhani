'use client'

import { useEffect, useEffectEvent, useRef } from 'react'

// Dialog konfirmasi aksi penting (Figma "State Umum UI" – Dialog Konfirmasi Hapus). Tombol utama merah untuk aksi
// yang tidak bisa dibatalkan, Batal mendapat fokus pertama agar Enter tidak langsung menghapus. Escape = Batal.
export default function DialogKonfirmasi({
  judul,
  children,
  labelYa = 'Ya, Hapus',
  bahaya = true,
  memproses = false,
  onYa,
  onBatal,
}) {
  const tombolBatal = useRef(null)
  const batal = useEffectEvent(() => {
    if (!memproses) onBatal?.()
  })
  useEffect(() => {
    tombolBatal.current?.focus()
    const saatTombol = (e) => {
      if (e.key === 'Escape') batal()
    }
    document.addEventListener('keydown', saatTombol)
    return () => document.removeEventListener('keydown', saatTombol)
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={judul}
    >
      <div className="kotak-rs w-full max-w-md rounded-3xl p-6 shadow-2xl">
        <div className="flex items-start gap-4">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
              bahaya ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
            }`}
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-black text-slate-800">{judul}</h3>
            <div className="mt-1.5 text-sm text-slate-600">{children}</div>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            ref={tombolBatal}
            type="button"
            onClick={onBatal}
            disabled={memproses}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onYa}
            disabled={memproses}
            className={`interaksi-rs rounded-xl px-5 py-2 text-sm font-extrabold text-white disabled:opacity-60 ${
              bahaya ? 'bg-red-700 hover:bg-red-800' : 'bg-[#0D631B] hover:bg-[#094a14]'
            }`}
          >
            {memproses ? 'Memproses...' : labelYa}
          </button>
        </div>
      </div>
    </div>
  )
}
