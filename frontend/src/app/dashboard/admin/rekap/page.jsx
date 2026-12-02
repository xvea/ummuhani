'use client'

import KotakGagalMuat, { pesanGagal } from '@/components/dashboard/KotakGagalMuat'
import { useSesi } from '@/components/dashboard/KerangkaDashboard'
import { KELAS_ISIAN_DASAR } from '@/components/dashboard/admin/IsianForm'
import LaporanRekapCetak from '@/components/dashboard/admin/rekap/LaporanRekapCetak'
import TabelRekap from '@/components/dashboard/admin/rekap/TabelRekap'
import api, { sesiBerakhir } from '@/lib/api'
import { waktuCetakWib } from '@/lib/bukti-pendaftaran'
import { eksporTabel } from '@/lib/ekspor'
import { LABEL_STATUS, tanggalJakarta } from '@/lib/manajemen-antrian'
import { formatMenitDetik } from '@/lib/pelayanan'
import {
  cariRekap,
  durasiRingkas,
  filterHariIni,
  kepatuhanTarget,
  KOLOM_EKSPOR_REKAP,
  paramFilter,
  periksaFilter,
  periodeTeks,
  targetTungguDetik,
} from '@/lib/rekap-admin'
import { useCetakLembar } from '@/lib/useCetakLembar'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

const PER_HALAMAN = 10

// Rekapitulasi & Laporan Antrian Pasien (FR-08, AD #11): Admin menentukan filter (rentang tanggal, poli, status),
// menekan "Cari Data", lalu tabel rekap diperbarui. Waktu tunggu task1 → task2, durasi layanan loket task2 → task3,
// dilewati & batal, ekspor Excel, dan cetak laporan A4 (simpan sebagai PDF lewat jendela cetak).
export default function RekapAntrianPage() {
  const { user } = useSesi()
  const [filter, setFilter] = useState(null)
  const [polies, setPolies] = useState([])
  const [hasil, setHasil] = useState(null)
  const [muat, setMuat] = useState({ status: 'memuat' })
  const [memuat, setMemuat] = useState(false)
  const [galatFilter, setGalatFilter] = useState('')
  const [cari, setCari] = useState('')
  const [halaman, setHalaman] = useState(1)
  const urutMuat = useRef(0)
  const { lembar, cetak } = useCetakLembar()

  const muatRekap = useCallback(async (f) => {
    const urut = ++urutMuat.current
    setMemuat(true)
    try {
      const res = await api.get('/admin/rekap', { params: paramFilter(f) })
      if (urut !== urutMuat.current) return
      setHasil(res.data?.data || null)
      setMuat({ status: 'siap' })
      setHalaman(1)
    } catch (err) {
      if (urut !== urutMuat.current || sesiBerakhir(err)) return
      console.error('Gagal memuat rekap antrian:', err)
      setMuat({ status: 'gagal', pesan: pesanGagal(err) })
    } finally {
      if (urut === urutMuat.current) setMemuat(false)
    }
  }, [])

  // Saat dibuka: rekap hari ini (tanggal dihitung setelah tampil, bukan saat prerender).
  useEffect(() => {
    const id = setTimeout(() => {
      const awal = filterHariIni()
      setFilter(awal)
      muatRekap(awal)
    }, 0)
    api
      .get('/poli')
      .then((res) => setPolies(Array.isArray(res.data?.data) ? res.data.data : []))
      .catch(() => {})
    return () => clearTimeout(id)
  }, [muatRekap])

  useLayoutEffect(() => () => setGalatFilter(''), [])

  const ubah = (nama) => (e) => {
    setFilter((f) => ({ ...f, [nama]: e.target.value }))
    setGalatFilter('')
  }

  const cariData = () => {
    const galat = periksaFilter(filter)
    if (galat) {
      setGalatFilter(galat)
      return
    }
    muatRekap(filter)
  }

  const reset = () => {
    const awal = filterHariIni()
    setFilter(awal)
    setGalatFilter('')
    setCari('')
    muatRekap(awal)
  }

  const baris = useMemo(() => cariRekap(hasil?.rows || [], cari), [hasil, cari])
  const ringkas = hasil?.summary
  const patuh = useMemo(() => kepatuhanTarget(hasil?.rows || []), [hasil])
  const targetTunggu = targetTungguDetik()
  const jumlahHalaman = Math.max(1, Math.ceil(baris.length / PER_HALAMAN))
  const aman = Math.min(halaman, jumlahHalaman)
  const tampil = baris.slice((aman - 1) * PER_HALAMAN, aman * PER_HALAMAN)
  const periode = periodeTeks(hasil?.filters)
  const namaPoli = hasil?.filters?.poli ? polies.find((p) => p.kode_poli === hasil.filters.poli.toUpperCase())?.poli || hasil.filters.poli : 'Semua Poliklinik'
  const namaStatus = hasil?.filters?.status ? LABEL_STATUS[hasil.filters.status] : 'Semua Status'

  const ekspor = () =>
    eksporTabel({
      format: 'xlsx',
      kolom: KOLOM_EKSPOR_REKAP,
      baris,
      namaBerkas: `rekap-antrian-${hasil?.filters?.tanggal_mulai || tanggalJakarta()}${hasil?.filters?.tanggal_selesai !== hasil?.filters?.tanggal_mulai ? `_${hasil?.filters?.tanggal_selesai}` : ''}`,
      judul: `Rekap Antrian Pasien – ${periode} – ${namaPoli} – ${namaStatus}`,
      namaLembar: 'Rekap Antrian',
    })

  const cetakLaporan = () =>
    cetak({
      periode,
      poli: namaPoli,
      status: namaStatus,
      oleh: user?.namalengkap || 'Administrator',
      waktuCetak: waktuCetakWib(new Date()),
      ringkasan: { ...ringkas, total: hasil.total },
      baris,
    })

  const kartu = [
    ['TOTAL ANTRIAN TERBIT', ringkas ? hasil.total : '–', 'Tiket', ringkas ? `Selesai ${ringkas.selesai} · Dilewati ${ringkas.dilewati} · Batal ${ringkas.batal}` : '', 'timbul-abu', 'text-slate-800'],
    ['RATA-RATA WAKTU TUNGGU', durasiRingkas(ringkas?.rata_rata_tunggu_detik), '', `Target < ${Math.round(targetTunggu / 60)} menit (ambil tiket → dipanggil)`, ringkas?.rata_rata_tunggu_detik > targetTunggu ? 'timbul-amber' : 'timbul-hijau', ringkas?.rata_rata_tunggu_detik > targetTunggu ? 'text-amber-700' : 'text-[#0D631B]'],
    ['DURASI LAYANAN LOKET', durasiRingkas(ringkas?.rata_rata_pelayanan_detik), '', `Rata-rata dipanggil → selesai di loket (target ${formatMenitDetik(patuh.target)})`, 'timbul-biru', 'text-sky-800'],
    ['KEPATUHAN TARGET LAYANAN', patuh.persen === null ? '–' : `${patuh.persen}%`, '', patuh.jumlah ? `${patuh.memenuhi} dari ${patuh.jumlah} pasien selesai sesuai target` : 'Belum ada pasien selesai', 'timbul-hijau', 'text-[#0D631B]'],
  ]

  return (
    <section className="space-y-5">
      <LaporanRekapCetak laporan={lembar} />

      <div className="kotak-timbul flex flex-wrap items-start justify-between gap-4 rounded-3xl p-6">
        <div>
          <span className="text-xs font-extrabold tracking-wider text-[#0D631B] uppercase">Evaluasi waktu pelayanan</span>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-800 sm:text-3xl">Rekapitulasi &amp; Laporan Antrian Pasien</h1>
          <p className="mt-1 max-w-2xl text-sm font-medium text-slate-600">
            Waktu tunggu, durasi layanan loket, serta nomor dilewati dan batal per poliklinik RS Ummu Hani.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={ekspor}
            disabled={!hasil || memuat}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-[#0D631B] shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-emerald-50 disabled:opacity-50"
          >
            Ekspor ke Excel (XLSX)
          </button>
          <button
            type="button"
            onClick={cetakLaporan}
            disabled={!hasil || memuat}
            title="Pilih 'Simpan sebagai PDF' di jendela cetak untuk membuat file PDF"
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:opacity-50"
          >
            Cetak Laporan / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {kartu.map(([label, nilai, satuan, sub, timbul, warna]) => (
          <div key={label} data-kartu={label} className={`kotak-timbul ${timbul} rounded-2xl p-5`}>
            <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">{label}</span>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className={`text-3xl font-black tabular-nums ${warna}`}>{nilai}</span>
              {satuan && <span className="text-sm font-semibold text-slate-600">{satuan}</span>}
            </div>
            <p className="mt-1.5 text-xs font-semibold text-slate-600">{sub}</p>
          </div>
        ))}
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          cariData()
        }}
        className="kotak-timbul rounded-3xl p-5"
      >
        <h2 className="text-base font-black text-slate-800">Parameter Audit &amp; Filter Data</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-xs font-bold text-slate-600">
            TANGGAL MULAI
            <input type="date" value={filter?.mulai || ''} onChange={ubah('mulai')} className={`${KELAS_ISIAN_DASAR} mt-1 block w-44`} />
          </label>
          <label className="text-xs font-bold text-slate-600">
            TANGGAL SELESAI
            <input type="date" value={filter?.selesai || ''} onChange={ubah('selesai')} className={`${KELAS_ISIAN_DASAR} mt-1 block w-44`} />
          </label>
          <label className="text-xs font-bold text-slate-600">
            POLIKLINIK TUJUAN
            <select value={filter?.poli || ''} onChange={ubah('poli')} className={`${KELAS_ISIAN_DASAR} mt-1 block w-60`}>
              <option value="">Semua Poliklinik</option>
              {polies.map((p) => (
                <option key={p.kode_poli} value={p.kode_poli}>
                  {p.poli}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-slate-600">
            STATUS AKHIR
            <select value={filter?.status || ''} onChange={ubah('status')} className={`${KELAS_ISIAN_DASAR} mt-1 block w-48`}>
              <option value="">Semua Status</option>
              {Object.entries(LABEL_STATUS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={!filter || memuat}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#094a14] disabled:opacity-50"
          >
            {memuat ? 'Mencari...' : 'Cari Data'}
          </button>
          <button type="button" onClick={reset} disabled={memuat} className="interaksi-rs rounded-xl px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50">
            Reset
          </button>
        </div>
        {galatFilter && (
          <p role="alert" className="mt-2 text-xs font-bold text-red-600">
            {galatFilter}
          </p>
        )}
      </form>

      {muat.status === 'gagal' ? (
        <KotakGagalMuat judul="Data rekap tidak dapat dimuat" pesan={muat.pesan} onCobaLagi={cariData} memuat={memuat} testId="gagal-muat-rekap" />
      ) : !hasil ? (
        <div className="kotak-timbul rounded-3xl px-6 py-10 text-center text-sm font-semibold text-slate-500">Memuat data rekap...</div>
      ) : (
        <div className="kotak-timbul overflow-hidden rounded-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-black text-slate-800">Data Log Antrian Pasien</h2>
              <span data-periode className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                Periode: {periode} · {namaPoli} · {namaStatus}
              </span>
            </div>
            <input
              type="search"
              value={cari}
              onChange={(e) => {
                setCari(e.target.value)
                setHalaman(1)
              }}
              placeholder="Cari nomor, RM, atau nama..."
              className={`${KELAS_ISIAN_DASAR} w-72`}
            />
          </div>
          <TabelRekap baris={tampil} tampilTanggal={hasil.filters.tanggal_mulai !== hasil.filters.tanggal_selesai} targetTungguDetik={targetTunggu} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-slate-200 px-6 py-3 text-xs text-slate-500">
            <span>
              Menampilkan <strong>{tampil.length}</strong> dari <strong>{baris.length}</strong> data antrian
            </span>
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={aman <= 1} onClick={() => setHalaman(aman - 1)} className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1 font-bold text-slate-600 disabled:opacity-40">
                ‹ Sebelumnya
              </button>
              <span className="rounded-lg bg-[#0D631B] px-3 py-1 font-extrabold text-white">
                {aman} / {jumlahHalaman}
              </span>
              <button type="button" disabled={aman >= jumlahHalaman} onClick={() => setHalaman(aman + 1)} className="interaksi-rs rounded-lg border-[1.5px] border-slate-300 bg-white px-3 py-1 font-bold text-slate-600 disabled:opacity-40">
                Selanjutnya ›
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
