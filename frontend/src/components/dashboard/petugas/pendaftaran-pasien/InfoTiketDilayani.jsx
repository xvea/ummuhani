'use client'

import Link from 'next/link'

// Tiket yang sedang dilayani loket ini (F45). Halaman Pendaftaran tidak pernah membuat tiket sendiri:
// bila loket ini belum memanggil pasien, petugas diarahkan ke Panel Loket.
export default function InfoTiketDilayani({ activeTicket, loketLabel, memuat = false, gagal = false, onMuatUlang }) {
  if (!activeTicket && gagal) {
    return (
      <div
        role="alert"
        data-testid="tiket-gagal"
        className="kotak-timbul flex flex-wrap items-center justify-between gap-4 rounded-2xl border-[1.5px] border-red-200 bg-red-50 px-5 py-4"
      >
        <div className="space-y-1">
          <p className="text-sm font-black text-red-700">Tiket yang sedang dilayani tidak dapat dimuat</p>
          <p className="text-xs font-semibold text-red-700">
            Server tidak dapat dihubungi. Periksa koneksi; halaman memuat ulang otomatis setelah tersambung kembali.
          </p>
        </div>
        {onMuatUlang && (
          <button
            type="button"
            onClick={onMuatUlang}
            className="interaksi-rs rounded-xl border-[1.5px] border-red-300 bg-white px-4 py-2.5 text-sm font-extrabold text-red-700 hover:bg-red-100"
          >
            Coba Lagi
          </button>
        )}
      </div>
    )
  }

  if (!activeTicket) {
    return (
      <div
        role="status"
        data-testid="tanpa-tiket"
        className="kotak-timbul flex flex-wrap items-center justify-between gap-4 rounded-2xl border-[1.5px] border-amber-300 bg-amber-50 px-5 py-4"
      >
        <div className="space-y-1">
          <p className="text-sm font-black text-amber-900">
            {memuat ? 'Memeriksa tiket yang sedang dilayani…' : `${loketLabel || 'Loket ini'} belum melayani pasien`}
          </p>
          {!memuat && (
            <p className="text-xs font-semibold text-amber-800">
              Panggil nomor antrian di Panel Loket terlebih dahulu. Formulir pendaftaran terbuka setelah ada pasien yang
              sedang dilayani di loket ini.
            </p>
          )}
        </div>
        {!memuat && (
          <Link
            href="/dashboard/petugas"
            className="interaksi-rs rounded-xl bg-[#0D631B] px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14]"
          >
            Buka Panel Loket
          </Link>
        )}
      </div>
    )
  }

  const namaPoli = activeTicket.poliRef?.poli || activeTicket.poli

  return (
    <div className="kotak-timbul flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-3.5">
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <span className="flex items-center gap-2 font-extrabold tracking-wide text-[#0D631B] uppercase">
          <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
          PENDAFTARAN RAWAT JALAN AKTIF
        </span>
        {namaPoli && <span className="font-bold text-slate-600">Tujuan: {namaPoli}</span>}
        {activeTicket.norm && (
          <span
            data-testid="tiket-terdaftar"
            className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-extrabold text-emerald-800 tabular-nums"
          >
            Sudah didaftarkan · No. RM {activeTicket.norm}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border-[1.5px] border-amber-300 bg-amber-50 px-3.5 py-2 text-sm">
        <span className="font-semibold text-amber-800">Tiket yang sedang dilayani:</span>
        <span className="text-base font-black text-amber-900 tabular-nums">{activeTicket.tiketreg}</span>
        <span className="rounded-lg bg-amber-200/70 px-2 py-0.5 text-sm font-extrabold text-amber-900">
          {loketLabel || 'Loket 01'}
        </span>
      </div>
    </div>
  )
}
