'use client'

import PesanSementara from '@/components/PesanSementara'
import { useSesi } from '@/components/dashboard/KerangkaDashboard'
import { formatLoket } from '@/components/dashboard/menu'
import InfoSuaraDisplay from '@/components/dashboard/petugas/manajemen-antrian/InfoSuaraDisplay'
import TabelAntrian from '@/components/dashboard/petugas/manajemen-antrian/TabelAntrian'
import FilterAntrian from '@/components/dashboard/petugas/manajemen-antrian/FilterAntrian'
import JudulManajemenAntrian from '@/components/dashboard/petugas/manajemen-antrian/JudulManajemenAntrian'
import StatistikAntrian from '@/components/dashboard/petugas/manajemen-antrian/StatistikAntrian'
import api, { sesiBerakhir } from '@/lib/api'
import { gabungAntrian, pesanAksi } from '@/lib/antrian-loket'
import { eksporTabel } from '@/lib/ekspor'
import {
  hitungStatus,
  KOLOM_EKSPOR,
  namaBerkasEkspor,
  saringAntrian,
  siaranBerlaku,
  tanggalJakarta,
} from '@/lib/manajemen-antrian'
import { createKioskSocket, gabungRuang } from '@/lib/socket'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

const PAGE_SIZE = 10
// Siaran yang mengubah antrian lain (nomor dilewati kembali, Batal): daftar dimuat ulang di latar belakang.
const AKSI_MUAT_ULANG = ['call', 'skip', 'cancel', 'return']

export default function ManajemenAntrianPage() {
  const { user } = useSesi()
  const [queues, setQueues] = useState([])
  const [polies, setPolies] = useState([])
  // memuat | siap | gagal – data yang gagal dimuat tidak ditampilkan seolah kosong.
  const [muat, setMuat] = useState({ status: 'memuat', tanggal: null })
  const [loading, setLoading] = useState(false)
  const [calling, setCalling] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [pesan, setPesan] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [poliFilter, setPoliFilter] = useState('all')
  const [penjaminFilter, setPenjaminFilter] = useState('all')
  // Tanggal diisi setelah tampil (new Date() tidak boleh dipakai saat prerender).
  const [hariIni, setHariIni] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState('asc')
  const [page, setPage] = useState(1)

  // Tanggal yang dilihat: isian tanggal (dikosongkan = kembali ke hari ini).
  const tanggalDilihat = dateFilter || hariIni
  const tanggalRef = useRef('')
  // Nomor permintaan terakhir: jawaban yang terlambat (tanggal sudah diganti) diabaikan.
  const urutMuat = useRef(0)
  // Kunci klik ganda "+ Panggil Antrian" (F41): terkunci saat ditekan, sebelum tampilan diperbarui.
  const panggilBerjalan = useRef(false)

  useEffect(() => {
    const id = setTimeout(() => {
      const tanggal = tanggalJakarta()
      setHariIni(tanggal)
      setDateFilter(tanggal)
    }, 0)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    tanggalRef.current = tanggalDilihat
  }, [tanggalDilihat])

  const fetchData = useCallback(async (tanggal, { diam = false } = {}) => {
    if (!tanggal) return null
    const urut = ++urutMuat.current
    if (!diam) setLoading(true)
    try {
      const [antrianRes, poliRes] = await Promise.all([
        api.get('/antrian', { params: { tanggal } }),
        api.get('/poli'),
      ])
      if (urut !== urutMuat.current) return null
      const rows = Array.isArray(antrianRes.data?.data) ? antrianRes.data.data : []
      setQueues(rows)
      setPolies(Array.isArray(poliRes.data?.data) ? poliRes.data.data : [])
      setMuat({ status: 'siap', tanggal })
      return rows
    } catch (err) {
      if (urut !== urutMuat.current) return null
      // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
      if (!sesiBerakhir(err)) {
        console.error('Gagal memuat manajemen antrian:', err)
        setMuat({
          status: 'gagal',
          tanggal,
          pesan:
            err?.response?.data?.message ||
            (err?.response ? 'Server menolak permintaan.' : 'Server tidak dapat dihubungi. Periksa jaringan atau server.'),
        })
      }
      return null
    } finally {
      if (urut === urutMuat.current && !diam) setLoading(false)
    }
  }, [])

  // Halaman bisa disembunyikan Next.js (<Activity>) lalu tampil lagi: pesan lama tidak ikut muncul kembali.
  useLayoutEffect(
    () => () => {
      setPesan(null)
      setErrorMsg('')
      setCalling(false)
      panggilBerjalan.current = false
    },
    []
  )

  // Data tanggal yang dilihat dimuat setiap kali tanggal berganti.
  useEffect(() => {
    if (!tanggalDilihat) return
    ;(async () => {
      await fetchData(tanggalDilihat)
    })()
  }, [tanggalDilihat, fetchData])

  // Socket.io: ruang petugas diberikan Backend dari sesi login. Setiap kali tersambung (termasuk setelah
  // koneksi putus) data dimuat ulang agar perubahan yang terlewat ikut tampil (F18).
  useEffect(() => {
    let active = true
    let timer = null
    const muatUlangNanti = () => {
      clearTimeout(timer)
      timer = setTimeout(() => active && fetchData(tanggalRef.current, { diam: true }), 400)
    }

    const socket = createKioskSocket()
    const lepasRuang = gabungRuang(socket, null, () => active && fetchData(tanggalRef.current, { diam: true }))

    const handleQueueUpdate = ({ queue, actionType }) => {
      if (!queue?.tiketreg || !siaranBerlaku(tanggalRef.current)) return
      setQueues((prev) => gabungAntrian(prev, queue))
      if (AKSI_MUAT_ULANG.includes(actionType)) muatUlangNanti()
    }
    // Poli ditambah/diubah Admin: pilihan filter poli ikut diperbarui.
    const handlePoli = () => muatUlangNanti()

    socket.on('queue:update', handleQueueUpdate)
    socket.on('poli:update', handlePoli)
    return () => {
      active = false
      clearTimeout(timer)
      lepasRuang()
      socket.off('queue:update', handleQueueUpdate)
      socket.off('poli:update', handlePoli)
      socket.disconnect()
    }
  }, [fetchData])

  const siap = muat.status === 'siap' && muat.tanggal === tanggalDilihat
  const gagal = muat.status === 'gagal' && muat.tanggal === tanggalDilihat
  const counts = useMemo(() => hitungStatus(queues), [queues])

  const filtered = useMemo(
    () =>
      saringAntrian(queues, {
        cari: searchQuery,
        poli: poliFilter,
        penjamin: penjaminFilter,
        status: statusFilter,
        urutan: sortOrder,
      }),
    [queues, poliFilter, penjaminFilter, statusFilter, searchQuery, sortOrder]
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const loketLabel = formatLoket(user?.loket) || 'Loket 01'

  // Ekspor baris yang sedang tersaring (semua halaman tabel), bukan hanya 10 baris yang tampil.
  const handleExport = (format) => {
    eksporTabel({
      format,
      kolom: KOLOM_EKSPOR,
      baris: filtered,
      namaBerkas: namaBerkasEkspor(tanggalDilihat),
      judul: `Data Antrian Pasien – ${tanggalDilihat}`,
      namaLembar: `Antrian ${tanggalDilihat}`,
    })
  }

  // Panggil selalu dari antrean bersama semua poli (Keputusan 26): filter poli hanya untuk melihat daftar.
  const handleCallNext = async () => {
    if (panggilBerjalan.current) return
    panggilBerjalan.current = true
    setCalling(true)
    setErrorMsg('')
    try {
      const res = await api.post('/antrian/panggil', {})
      const antrian = res.data?.data
      if (antrian?.tiketreg && siaranBerlaku(tanggalRef.current)) setQueues((prev) => gabungAntrian(prev, antrian))
      const isi = pesanAksi('call', antrian, { loket: loketLabel })
      if (isi) setPesan({ ...isi, id: Date.now() })
      await fetchData(tanggalRef.current, { diam: true })
    } catch (err) {
      if (!sesiBerakhir(err)) setErrorMsg(err?.response?.data?.message || 'Gagal memanggil antrian berikutnya.')
    } finally {
      panggilBerjalan.current = false
      setCalling(false)
    }
  }

  const ubahFilter = (setter) => (nilai) => {
    setter(nilai)
    setPage(1)
  }

  return (
    <section className="space-y-5">
      {pesan && (
        <PesanSementara
          key={pesan.id}
          durasi={5000}
          onTutup={() => setPesan(null)}
          className="fixed top-20 right-8 z-30 w-[26rem] max-w-[calc(100vw-4rem)]"
        >
          {(tutup) => (
            <div
              data-pesan={pesan.jenis}
              className="kotak-timbul timbul-hijau flex items-start gap-3 rounded-2xl px-4 py-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.22)]"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#0D631B]">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-extrabold text-slate-800">{pesan.judul}</p>
                <p className="mt-0.5 text-slate-700">{pesan.detail}</p>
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
      )}

      <JudulManajemenAntrian
        onExport={handleExport}
        bisaEkspor={siap && filtered.length > 0}
        onRefresh={() => fetchData(tanggalDilihat)}
        onCallNext={handleCallNext}
        loading={loading}
        calling={calling}
      />

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="ml-4 text-red-500 hover:text-red-700">
            Tutup
          </button>
        </div>
      )}

      <StatistikAntrian
        hariIni={!tanggalDilihat || tanggalDilihat === hariIni}
        stats={
          siap
            ? { total: counts.all, called: counts.called, waiting: counts.waiting, done: counts.done }
            : null
        }
      />

      <FilterAntrian
        searchQuery={searchQuery}
        onSearchChange={ubahFilter(setSearchQuery)}
        poliFilter={poliFilter}
        onPoliFilterChange={ubahFilter(setPoliFilter)}
        polies={polies}
        penjaminFilter={penjaminFilter}
        onPenjaminFilterChange={ubahFilter(setPenjaminFilter)}
        dateFilter={dateFilter}
        onDateFilterChange={ubahFilter((nilai) => setDateFilter(nilai || hariIni))}
        statusFilter={statusFilter}
        onStatusFilterChange={ubahFilter(setStatusFilter)}
        sortOrder={sortOrder}
        onSortOrderChange={setSortOrder}
        counts={counts}
      />

      {gagal ? (
        <div
          role="alert"
          data-testid="gagal-muat-antrian"
          className="kotak-timbul timbul-merah flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-8"
        >
          <div>
            <p className="text-base font-extrabold text-red-800">Data antrian tidak dapat dimuat</p>
            <p className="mt-1 text-sm font-semibold text-red-700">{muat.pesan}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchData(tanggalDilihat)}
            disabled={loading}
            className="interaksi-rs rounded-xl bg-red-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-red-800 disabled:opacity-50"
          >
            {loading ? 'Memuat...' : 'Coba Lagi'}
          </button>
        </div>
      ) : siap ? (
        <TabelAntrian
          rows={paginatedRows}
          page={safePage}
          totalPages={totalPages}
          totalCount={filtered.length}
          onPageChange={setPage}
          kosongTotal={queues.length === 0}
        />
      ) : (
        <div className="kotak-timbul rounded-3xl px-6 py-10 text-center text-sm font-semibold text-slate-500">
          Memuat data antrian...
        </div>
      )}

      <InfoSuaraDisplay loketLabel={loketLabel} />
    </section>
  )
}
