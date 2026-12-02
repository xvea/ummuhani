'use client'

import { useEffect, useEffectEvent, useRef } from 'react'

// Modal formulir Admin: Escape menutup (kecuali sedang menyimpan), galat umum Backend tampil di atas tombol.
export default function ModalForm({ judul, keterangan, galat, menyimpan, labelSimpan = 'Simpan', onSimpan, onTutup, children, lebar = 'max-w-lg' }) {
  const formRef = useRef(null)
  const tutup = useEffectEvent(() => {
    if (!menyimpan) onTutup?.()
  })
  // Escape didengarkan di seluruh halaman: fokus bisa lepas dari modal saat tombol simpan sempat terkunci.
  useEffect(() => {
    const saatTombol = (e) => {
      if (e.key === 'Escape') tutup()
    }
    document.addEventListener('keydown', saatTombol)
    // Isian pertama langsung siap diketik.
    formRef.current?.querySelector('input:not([disabled]), select:not([disabled])')?.focus()
    return () => document.removeEventListener('keydown', saatTombol)
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={judul}
    >
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          onSimpan?.()
        }}
        className={`kotak-rs my-auto w-full ${lebar} space-y-4 rounded-3xl p-6 shadow-2xl`}
      >
        <div>
          <h3 className="text-lg font-black text-slate-800">{judul}</h3>
          {keterangan && <p className="mt-0.5 text-sm text-slate-600">{keterangan}</p>}
        </div>
        {children}
        {galat && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
            {galat}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onTutup}
            disabled={menyimpan}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={menyimpan}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2 text-sm font-extrabold text-white hover:bg-[#094a14] disabled:opacity-60"
          >
            {menyimpan ? 'Menyimpan...' : labelSimpan}
          </button>
        </div>
      </form>
    </div>
  )
}
