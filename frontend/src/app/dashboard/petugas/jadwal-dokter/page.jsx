'use client'

import PesanSementara from '@/components/PesanSementara'
import InfoSinkronDisplay from '@/components/dashboard/petugas/jadwal-dokter/InfoSinkronDisplay'
import FilterJadwalDokter from '@/components/dashboard/petugas/jadwal-dokter/FilterJadwalDokter'
import BannerJadwalDokter from '@/components/dashboard/petugas/jadwal-dokter/BannerJadwalDokter'
import TabelJadwalDokter from '@/components/dashboard/petugas/jadwal-dokter/TabelJadwalDokter'
import api, { sesiBerakhir } from '@/lib/api'
import {
  NAMA_HARI,
  nomorHari,
  pesanKehadiran,
  ringkasanKehadiran,
  saringDokter,
  SEMUA_HARI,
} from '@/lib/jadwal-dokter'
import { createKioskSocket, gabungRuang } from '@/lib/socket'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

// Siaran antrian yang mengubah jumlah tiket poli (kuota hari ini).
const AKSI_TIKET = ['create', 'cancel']

// Jadwal Dokter Petugas Loket (Chat 9, Keputusan 7, 10, 26): jadwal, jam praktik, dan kuota hanya-baca dari
// database; petugas hanya menandai hadir/tidak hadir untuk dokter aktif yang praktik hari ini (berlaku hari ini saja).
export default function JadwalDokterPage() {
  const [data, setData] = useState(null)
  const [muat, setMuat] = useState({ status: 'memuat' })
  const [selectedDay, setSelectedDay] = useState(null)
  const [poliFilter, setPoliFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [viewMode, setViewMode] = useState('table')
  const [searchQuery, setSearchQuery] = useState('')
  const [menyimpan, setMenyimpan] = useState(() => new Set())
  const [pesan, setPesan] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [tersambung, setTersambung] = useState(null)
  // Kunci per dokter: klik ganda pada sakelar yang sama tidak mengirim dua permintaan.
  const kunci = useRef(new Set())
  const urutMuat = useRef(0)

  const fetchJadwal = useCallback(async () => {
    const urut = ++urutMuat.current
    try {
      const res = await api.get('/dokter')
      if (urut !== urutMuat.current) return
      setData(res.data?.data || null)
      setMuat({ status: 'siap' })
    } catch (err) {
      if (urut !== urutMuat.current) return
      // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
      if (!sesiBerakhir(err)) {
        console.error('Gagal memuat jadwal dokter:', err)
        setMuat({
          status: 'gagal',
          pesan:
            err?.response?.data?.message ||
            (err?.response ? 'Server menolak permintaan.' : 'Server tidak dapat dihubungi. Periksa jaringan atau server.'),
        })
      }
    }
  }, [])

  // Halaman bisa disembunyikan Next.js (<Activity>) lalu tampil lagi: pesan lama tidak ikut muncul kembali.
  useLayoutEffect(
    () => () => {
      setPesan(null)
      setErrorMsg('')
    },
    []
  )

  // Socket.io: ruang petugas dari sesi login. Perubahan kehadiran/jadwal/poli dari perangkat lain (`poli:status`,
  // `poli:update`) dan tiket baru memuat ulang data; setelah tersambung lagi data yang terlewat dimuat ulang (F18).
  useEffect(() => {
    let active = true
    let timer = null
    const muatNanti = (jeda = 300) => {
      clearTimeout(timer)
      timer = setTimeout(() => active && fetchJadwal(), jeda)
    }
    ;(async () => {
      if (active) await fetchJadwal()
    })()

    const socket = createKioskSocket()
    const lepasRuang = gabungRuang(socket, null, () => active && muatNanti(0))
    const saatTersambung = () => setTersambung(true)
    const saatTerputus = () => setTersambung(false)
    const saatPoli = () => muatNanti()
    const saatAntrian = ({ actionType } = {}) => {
      if (AKSI_TIKET.includes(actionType)) muatNanti(1000)
    }
    socket.on('connect', saatTersambung)
    socket.on('disconnect', saatTerputus)
    socket.on('connect_error', saatTerputus)
    socket.on('poli:update', saatPoli)
    socket.on('poli:status', saatPoli)
    socket.on('queue:update', saatAntrian)

    return () => {
      active = false
      clearTimeout(timer)
      lepasRuang()
      socket.off('connect', saatTersambung)
      socket.off('disconnect', saatTerputus)
      socket.off('connect_error', saatTerputus)
      socket.off('poli:update', saatPoli)
      socket.off('poli:status', saatPoli)
      socket.off('queue:update', saatAntrian)
      socket.disconnect()
    }
  }, [fetchJadwal])

  const daftarDokter = useMemo(() => data?.dokter || [], [data])
  const daftarPoli = useMemo(() => data?.poli || [], [data])
  const hariIni = data?.hari || null
  // Tab hari bawaan = hari ini (dari tanggal server), bisa diganti petugas.
  const hariTab = selectedDay ?? (hariIni ? NAMA_HARI[hariIni] : SEMUA_HARI)

  const filtered = useMemo(
    () => saringDokter(daftarDokter, { hari: hariTab, poli: poliFilter, status: statusFilter, cari: searchQuery }),
    [daftarDokter, hariTab, poliFilter, statusFilter, searchQuery]
  )
  const ringkas = ringkasanKehadiran(daftarDokter)

  const ubahKehadiran = async (dokter, hadir) => {
    if (kunci.current.has(dokter.kodedokter)) return
    kunci.current.add(dokter.kodedokter)
    setMenyimpan((lama) => new Set(lama).add(dokter.kodedokter))
    setErrorMsg('')
    try {
      const res = await api.patch(`/dokter/${encodeURIComponent(dokter.kodedokter)}/kehadiran`, { hadir })
      const terbaru = res.data?.data
      if (terbaru?.kodedokter) {
        setData((lama) =>
          lama
            ? { ...lama, dokter: lama.dokter.map((d) => (d.kodedokter === terbaru.kodedokter ? { ...d, ...terbaru } : d)) }
            : lama
        )
        setPesan({ ...pesanKehadiran(terbaru), id: Date.now() })
      }
      // Kuota poli hari ini ikut berubah (dokter tidak hadir tidak dihitung): muat ulang di latar belakang.
      fetchJadwal()
    } catch (err) {
      if (!sesiBerakhir(err)) {
        setErrorMsg(err?.response?.data?.message || 'Kehadiran dokter gagal disimpan. Periksa koneksi lalu coba lagi.')
        // Data bisa sudah berubah di perangkat lain (dokter dinonaktifkan Admin, jadwal dihapus).
        if (err?.response?.status === 409 || err?.response?.status === 404) fetchJadwal()
      }
    } finally {
      kunci.current.delete(dokter.kodedokter)
      setMenyimpan((lama) => {
        const baru = new Set(lama)
        baru.delete(dokter.kodedokter)
        return baru
      })
    }
  }

  return (
    <section className="space-y-5">
      {pesan && (
        <PesanSementara
          key={pesan.id}
          durasi={6000}
          onTutup={() => setPesan(null)}
          className="fixed top-20 right-8 z-30 w-[26rem] max-w-[calc(100vw-4rem)]"
        >
          {(tutup) => (
            <div
              data-pesan="kehadiran"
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

      <BannerJadwalDokter
        activeDoctors={ringkas.hadir}
        totalDoctors={ringkas.praktikHariIni}
        activePolies={daftarPoli.filter((p) => p.buka).length}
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

      <FilterJadwalDokter
        selectedDay={hariTab}
        todayName={hariIni ? NAMA_HARI[hariIni] : ''}
        onDayChange={setSelectedDay}
        poliFilter={poliFilter}
        onPoliFilterChange={setPoliFilter}
        polies={daftarPoli.map((p) => ({ kode_poli: p.kode_poli, poli: p.poli }))}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {muat.status === 'gagal' && !data ? (
        <div
          role="alert"
          data-testid="gagal-muat-jadwal"
          className="kotak-timbul timbul-merah flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-8"
        >
          <div>
            <p className="text-base font-extrabold text-red-800">Jadwal dokter tidak dapat dimuat</p>
            <p className="mt-1 text-sm font-semibold text-red-700">{muat.pesan}</p>
          </div>
          <button
            type="button"
            onClick={() => fetchJadwal()}
            className="interaksi-rs rounded-xl bg-red-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-red-800"
          >
            Coba Lagi
          </button>
        </div>
      ) : data ? (
        <>
          {muat.status === 'gagal' && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
              Data terbaru tidak dapat dimuat ({muat.pesan}). Data di bawah mungkin belum yang terbaru.
            </div>
          )}
          <TabelJadwalDokter
            items={filtered}
            semuaDokter={daftarDokter}
            viewMode={viewMode}
            hariDipilih={nomorHari(hariTab)}
            hariIni={hariIni}
            poliHariIni={daftarPoli}
            menyimpan={menyimpan}
            onUbahKehadiran={ubahKehadiran}
          />
        </>
      ) : (
        <div className="kotak-timbul rounded-3xl px-6 py-10 text-center text-sm font-semibold text-slate-500">
          Memuat jadwal dokter...
        </div>
      )}

      <InfoSinkronDisplay tersambung={tersambung} />
    </section>
  )
}
