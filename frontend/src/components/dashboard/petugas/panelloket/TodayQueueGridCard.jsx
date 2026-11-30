'use client'

import Link from 'next/link'
import { formatLoket } from '@/components/dashboard/menu'
import { bisaDipanggilLangsung, keteranganDilewati, milikLoketIni } from '@/lib/antrian-loket'

function urutanTiket(a, b) {
  const na = Number(a.noindex)
  const nb = Number(b.noindex)
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
  return String(a.tiketreg || '').localeCompare(String(b.tiketreg || ''))
}

const STATUS_STYLE = {
  done: {
    card: 'border-emerald-300 bg-emerald-50',
    code: 'text-[#0D631B]',
    label: 'Selesai',
    badge: 'text-[#0D631B]',
  },
  called: {
    card: 'border-sky-400 bg-sky-100 ring-2 ring-sky-300/60',
    code: 'text-sky-900',
    label: 'Dilayani',
    badge: 'text-sky-800',
  },
  waiting: {
    card: 'border-amber-300 bg-amber-50',
    code: 'text-amber-800',
    label: 'Menunggu',
    badge: 'text-amber-700',
  },
  skipped: {
    card: 'border-red-300 bg-red-50',
    code: 'text-red-700',
    label: 'Dilewati',
    badge: 'text-red-700',
  },
  // Batal (Keputusan 21): sudah melewati batas lewati, status akhir – abu-abu agar berbeda dari Dilewati yang masih bisa kembali.
  cancelled: {
    card: 'border-slate-300 bg-slate-100',
    code: 'text-slate-500 line-through decoration-2',
    label: 'Batal',
    badge: 'text-slate-600',
  },
}

export default function TodayQueueGridCard({
  queues,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchChange,
  onRefresh,
  loading,
  onPrint,
  user = null,
  onCallDirect,
  bisaPanggilLangsung = false,
  actionLoading = null,
}) {
  const counts = {
    all: queues.length,
    done: queues.filter((q) => q.status_pendaftaran === 'done').length,
    called: queues.filter((q) => q.status_pendaftaran === 'called').length,
    waiting: queues.filter((q) => q.status_pendaftaran === 'waiting').length,
    skipped: queues.filter((q) => q.status_pendaftaran === 'skipped').length,
    cancelled: queues.filter((q) => q.status_pendaftaran === 'cancelled').length,
  }

  // Urutan tiket diambil (= urutan panggil antrean bersama), sama untuk data dari server maupun dari Socket.io.
  const filtered = [...queues].sort(urutanTiket).filter((q) => {
    const matchStatus = statusFilter === 'all' || q.status_pendaftaran === statusFilter
    const qText = searchQuery.trim().toLowerCase()
    const matchSearch =
      !qText ||
      String(q.tiketreg || '')
        .toLowerCase()
        .includes(qText) ||
      String(q.pasien?.nama || '')
        .toLowerCase()
        .includes(qText)
    return matchStatus && matchSearch
  })

  const chips = [
    { key: 'all', label: `Semua (${counts.all})`, dot: 'bg-slate-400' },
    { key: 'done', label: `Selesai (${counts.done})`, dot: 'bg-emerald-600' },
    { key: 'called', label: `Sedang Dilayani (${counts.called})`, dot: 'bg-sky-600' },
    { key: 'waiting', label: `Menunggu (${counts.waiting})`, dot: 'bg-amber-500' },
    { key: 'skipped', label: `Dilewati (${counts.skipped})`, dot: 'bg-red-600' },
    { key: 'cancelled', label: `Batal (${counts.cancelled})`, dot: 'bg-slate-500' },
  ]

  return (
    <div className="kotak-timbul flex flex-col justify-between rounded-3xl p-5">
      {/* Filter Bar & Search */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            {chips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => onStatusFilterChange(chip.key)}
                aria-pressed={statusFilter === chip.key}
                className={`interaksi-rs flex items-center gap-1.5 rounded-full border-[1.5px] px-2.5 py-1.5 text-xs font-bold ${
                  statusFilter === chip.key
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${chip.dot}`} />
                {chip.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari No. Antrian..."
              className="w-40 rounded-xl border-[1.5px] border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-inner outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Muat ulang daftar antrian"
              className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white p-2 text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-slate-100 disabled:opacity-50"
            >
              <svg className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Header */}
        <div className="mt-4 mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-slate-800">Daftar Antrian Pendaftaran Hari Ini</h2>
            <p className="text-xs text-slate-600">Diperbarui otomatis setiap ada perubahan antrian</p>
          </div>
        </div>

        {/* 4-Column Mini Ticket Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs font-semibold text-slate-500">
            Tidak ada antrian yang sesuai dengan filter saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filtered.map((item) => {
              const style = STATUS_STYLE[item.status_pendaftaran] || STATUS_STYLE.waiting
              const isBpjs = (item.jenisantrian || 'Umum').toLowerCase() === 'bpjs'
              const dilayaniLoketLain = item.status_pendaftaran === 'called' && !milikLoketIni(item, user)
              const pernahDilewati =
                ['skipped', 'cancelled'].includes(item.status_pendaftaran) || Number(item.jumlah_lewati) > 0
              const panggilLangsung = Boolean(onCallDirect) && bisaDipanggilLangsung(item)
              return (
                <div
                  key={item.tiketreg || item.noindex}
                  data-tiket={item.tiketreg}
                  data-status={item.status_pendaftaran}
                  className={`flex flex-col justify-between rounded-2xl border-[1.5px] p-3 shadow-[0_2px_0_rgba(52,84,120,0.15)] transition ${style.card}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-base font-black tracking-tight tabular-nums ${style.code}`}>
                      {item.tiketreg}
                    </span>
                    <span className={`text-xs font-extrabold uppercase ${style.badge}`}>
                      {dilayaniLoketLain && item.loket ? formatLoket(item.loket) : style.label}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-1 text-xs">
                    <span className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-extrabold text-slate-700 uppercase">
                      {isBpjs ? 'BPJS' : 'UMUM'}
                    </span>
                    <span className="font-semibold text-slate-600">
                      {item.jamdatang ? String(item.jamdatang).slice(0, 5) : '--:--'}
                    </span>
                  </div>

                  <p className="mt-2 truncate text-xs font-bold text-slate-700">
                    {item.pasien?.nama || item.poliRef?.poli || item.poli}
                  </p>

                  {pernahDilewati && (
                    <p
                      className={`mt-1 truncate text-xs font-semibold ${
                        item.status_pendaftaran === 'cancelled' ? 'text-slate-600' : 'text-red-700'
                      }`}
                    >
                      {keteranganDilewati(item)}
                    </p>
                  )}

                  {panggilLangsung && (
                    <button
                      type="button"
                      onClick={() => onCallDirect(item.tiketreg)}
                      disabled={!bisaPanggilLangsung}
                      aria-label={`Panggil langsung ${item.tiketreg}`}
                      title={
                        bisaPanggilLangsung
                          ? 'Pasien datang ke loket: panggil nomor ini sekarang'
                          : 'Selesaikan atau lewati pasien yang sedang dilayani terlebih dahulu'
                      }
                      className="interaksi-rs mt-2 rounded-lg border-[1.5px] border-red-300 bg-white px-2 py-1.5 text-xs font-extrabold text-red-700 shadow-[0_2px_0_rgba(180,35,24,0.2)] hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {actionLoading === 'langsung' ? 'Memanggil...' : 'Panggil Langsung'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm text-slate-600">
        <span>
          Menampilkan <strong>{filtered.length}</strong> dari <strong>{queues.length}</strong> antrian hari ini
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrint}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2 font-bold text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-slate-100"
          >
            Cetak Rekap Antrian
          </button>
          {/* Daftar lengkap dengan cari, filter poli/jenis/tanggal, dan ekspor ada di Manajemen Antrian. */}
          <Link
            href="/dashboard/petugas/antrian"
            className="interaksi-rs rounded-xl border-[1.5px] border-emerald-300 bg-emerald-50 px-3.5 py-2 font-extrabold text-[#0D631B] shadow-[0_2px_0_rgba(13,99,27,0.25)] hover:bg-emerald-100"
          >
            Lihat Seluruh {queues.length} Pasien →
          </Link>
        </div>
      </div>
    </div>
  )
}
