'use client'

import DialogKonfirmasi from '@/components/dashboard/DialogKonfirmasi'
import KotakGagalMuat, { pesanGagal } from '@/components/dashboard/KotakGagalMuat'
import PenandaKoneksi from '@/components/dashboard/PenandaKoneksi'
import PesanMelayang from '@/components/dashboard/PesanMelayang'
import { KELAS_ISIAN_DASAR as KELAS_ISIAN } from '@/components/dashboard/admin/IsianForm'
import DaftarDokterJadwal from '@/components/dashboard/admin/manajemen-poli/DaftarDokterJadwal'
import FormDokter from '@/components/dashboard/admin/manajemen-poli/FormDokter'
import FormJadwal from '@/components/dashboard/admin/manajemen-poli/FormJadwal'
import FormPoli from '@/components/dashboard/admin/manajemen-poli/FormPoli'
import TabelPoli from '@/components/dashboard/admin/manajemen-poli/TabelPoli'
import api, { sesiBerakhir } from '@/lib/api'
import { eksporTabel } from '@/lib/ekspor'
import { saringDokter } from '@/lib/jadwal-dokter'
import { tanggalJakarta } from '@/lib/manajemen-antrian'
import {
  bodyDokter,
  bodyJadwal,
  bodyPoli,
  DOKTER_KOSONG,
  galatDariBackend,
  geserUrutan,
  hitungPerPoli,
  isianDariPoli,
  JADWAL_KOSONG,
  KOLOM_EKSPOR_POLI,
  periksaDokter,
  periksaJadwal,
  periksaPoli,
  POLI_KOSONG,
  saringPoli,
  tulisanJadwal,
} from '@/lib/manajemen-poli'
import { useSiaranDashboard } from '@/lib/useSiaranDashboard'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

const LABEL_POLI = { kode_poli: 'Kode poli', poli: 'Nama poliklinik', huruf_antrian: 'Huruf antrian', kuota: 'Kuota', lokasi: 'Lokasi', deskripsi: 'Deskripsi', ikon: 'Ikon' }

// Manajemen Poliklinik (FR-06, AD #9, Keputusan 6, 10, 11, 12): tambah/ubah/hapus poli, buka/tutup (satu atau semua),
// urutan tampil Kiosk, ikon; dokter, jadwal praktik, dan kuota (hanya Admin). Semua perubahan langsung disiarkan ke
// Kiosk, Display, Pendaftaran, dan Jadwal Dokter petugas.
export default function ManajemenPoliPage() {
  const [data, setData] = useState(null)
  const [muat, setMuat] = useState({ status: 'memuat' })
  const [tab, setTab] = useState('poli')
  const [cari, setCari] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [cariDokter, setCariDokter] = useState('')
  const [poliDokter, setPoliDokter] = useState('all')
  const [modal, setModal] = useState(null)
  const [konfirmasi, setKonfirmasi] = useState(null)
  const [sibuk, setSibuk] = useState(null)
  const [prosesKonfirmasi, setProsesKonfirmasi] = useState(false)
  const [pesan, setPesan] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const urutMuat = useRef(0)
  const timer = useRef(null)
  // Satu aksi pada satu waktu: klik ganda tidak mengirim dua permintaan.
  const aksiBerjalan = useRef(false)

  const muatData = useCallback(async () => {
    const urut = ++urutMuat.current
    try {
      const [poli, dokter, antrian] = await Promise.all([api.get('/admin/poli'), api.get('/admin/dokter'), api.get('/antrian')])
      if (urut !== urutMuat.current) return
      setData({
        poli: Array.isArray(poli.data?.data) ? poli.data.data : [],
        dokter: dokter.data?.data?.dokter || [],
        hariIni: dokter.data?.data?.hari || null,
        antrian: Array.isArray(antrian.data?.data) ? antrian.data.data : [],
      })
      setMuat({ status: 'siap' })
    } catch (err) {
      if (urut !== urutMuat.current || sesiBerakhir(err)) return
      console.error('Gagal memuat manajemen poli:', err)
      setMuat({ status: 'gagal', pesan: pesanGagal(err) })
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      await muatData()
    })()
    return () => clearTimeout(timer.current)
  }, [muatData])

  // Halaman bisa disembunyikan Next.js (<Activity>) lalu tampil lagi: modal, dialog, dan pesan lama ditutup.
  useLayoutEffect(
    () => () => {
      setModal(null)
      setKonfirmasi(null)
      setPesan(null)
      setErrorMsg('')
      setSibuk(null)
      setProsesKonfirmasi(false)
      aksiBerjalan.current = false
    },
    []
  )

  const tersambung = useSiaranDashboard({
    onMuatUlang: () => muatData(),
    onSiaran: () => {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => muatData(), 500)
    },
  })

  const polies = useMemo(() => data?.poli || [], [data])
  const perPoli = useMemo(() => hitungPerPoli(data?.antrian || []), [data])
  const dokterPerPoli = useMemo(() => {
    const peta = {}
    for (const d of data?.dokter || []) if (d.aktif && d.kode_poli) (peta[d.kode_poli] ||= []).push(d.namadokter)
    return peta
  }, [data])
  const polisTersaring = useMemo(() => saringPoli(polies, { cari, status: filterStatus }), [polies, cari, filterStatus])
  const dokterTersaring = useMemo(
    () => saringDokter(data?.dokter || [], { poli: poliDokter, cari: cariDokter }),
    [data, poliDokter, cariDokter]
  )
  const jumlah = useMemo(() => {
    const semua = Object.values(perPoli)
    return {
      buka: polies.filter((p) => p.aktifonline === 1).length,
      tiket: semua.reduce((n, p) => n + p.total, 0),
      selesai: semua.reduce((n, p) => n + p.selesai, 0),
      menunggu: semua.reduce((n, p) => n + p.menunggu, 0),
    }
  }, [perPoli, polies])

  // Menjalankan satu aksi ke Backend dengan kunci klik ganda; galat ditampilkan di kotak merah atas.
  const jalankan = async (fn, { kunci = null } = {}) => {
    if (aksiBerjalan.current) return false
    aksiBerjalan.current = true
    if (kunci) setSibuk(kunci)
    setErrorMsg('')
    try {
      await fn()
      return true
    } catch (err) {
      if (!sesiBerakhir(err)) setErrorMsg(galatDariBackend(err).pesan)
      return false
    } finally {
      aksiBerjalan.current = false
      setSibuk(null)
    }
  }

  const beriPesan = (judul, detail, jenis = 'hijau') => setPesan({ id: Date.now(), judul, detail, jenis })

  // ---------- Poli ----------
  const bukaFormPoli = (poli = null) =>
    setModal({ jenis: 'poli', baru: !poli, isian: poli ? isianDariPoli(poli) : { ...POLI_KOSONG }, galat: {}, galatUmum: '' })

  const ubahIsian = (nama, nilai) =>
    setModal((m) => ({ ...m, isian: { ...m.isian, [nama]: nilai }, galat: { ...m.galat, [nama]: undefined } }))

  // Simpan formulir di modal: periksa di browser dulu, lalu Backend; galat Backend ditampilkan per isian.
  const simpanModal = async ({ periksa, kirim, berhasil, label = {} }) => {
    const galat = periksa(modal.isian)
    if (Object.keys(galat).length) {
      setModal((m) => ({ ...m, galat, galatUmum: 'Periksa kembali isian yang ditandai merah.' }))
      return
    }
    if (aksiBerjalan.current) return
    aksiBerjalan.current = true
    setModal((m) => ({ ...m, menyimpan: true, galatUmum: '' }))
    try {
      const res = await kirim(modal)
      setModal(null)
      berhasil(res.data?.data)
      await muatData()
    } catch (err) {
      if (sesiBerakhir(err)) return
      const { pesan: p, isian } = galatDariBackend(err, label)
      setModal((m) => (m ? { ...m, menyimpan: false, galat: { ...m.galat, ...isian }, galatUmum: p } : m))
    } finally {
      aksiBerjalan.current = false
    }
  }

  const simpanPoli = () =>
    simpanModal({
      periksa: (isian) => periksaPoli(isian, { baru: modal.baru }),
      kirim: (m) =>
        m.baru
          ? api.post('/admin/poli', bodyPoli(m.isian, { baru: true }))
          : api.put(`/admin/poli/${encodeURIComponent(m.isian.kode_poli)}`, bodyPoli(m.isian, { baru: false })),
      berhasil: (poli) =>
        beriPesan(
          modal.baru ? 'Poliklinik ditambahkan' : 'Poliklinik diperbarui',
          modal.baru ? `${poli?.poli} (huruf ${poli?.huruf_antrian}) masih Tutup; buka bila siap melayani.` : `${poli?.poli} langsung diperbarui di Kiosk dan Display.`
        ),
      label: LABEL_POLI,
    })

  const bukaTutup = (poli) =>
    jalankan(
      async () => {
        const buka = poli.aktifonline !== 1
        await api.patch(`/admin/poli/${encodeURIComponent(poli.kode_poli)}/status`, { aktifonline: buka ? 1 : 0 })
        beriPesan(buka ? 'Poli dibuka' : 'Poli ditutup', buka ? `${poli.poli} bisa dipilih di Kiosk.` : `${poli.poli} tidak menerima tiket baru di Kiosk.`, buka ? 'hijau' : 'amber')
        await muatData()
      },
      { kunci: poli.kode_poli }
    )

  const geser = (kode, arah) => {
    const urutan = geserUrutan(polies, kode, arah)
    if (!urutan) return
    jalankan(
      async () => {
        await api.put('/admin/poli/urutan', { urutan })
        beriPesan('Urutan Kiosk disimpan', 'Kiosk menampilkan poli yang buka lebih dulu, lalu sesuai urutan ini.')
        await muatData()
      },
      { kunci: kode }
    )
  }

  const konfirmasiYa = async () => {
    const k = konfirmasi
    setProsesKonfirmasi(true)
    await jalankan(async () => {
      if (k.jenis === 'hapusPoli') {
        await api.delete(`/admin/poli/${encodeURIComponent(k.poli.kode_poli)}`)
        beriPesan('Poliklinik dihapus', `${k.poli.poli} tidak lagi tampil di Kiosk, Display, dan Pendaftaran.`)
      } else if (k.jenis === 'semua') {
        const res = await api.patch('/admin/poli/status-semua', { aktifonline: k.buka ? 1 : 0 })
        beriPesan(k.buka ? 'Semua poli dibuka' : 'Semua poli ditutup', `${res.data?.data?.jumlah ?? 0} poli berubah status.`, k.buka ? 'hijau' : 'amber')
      } else if (k.jenis === 'hapusJadwal') {
        await api.delete(`/admin/dokter/jadwal/${k.jadwal.id}`)
        beriPesan('Jadwal dihapus', `${k.dokter.namadokter}: ${tulisanJadwal(k.jadwal)}.`)
      }
      await muatData()
    })
    // Berhasil atau ditolak (mis. poli punya histori), dialog ditutup; galat tampil di kotak merah atas.
    setProsesKonfirmasi(false)
    setKonfirmasi(null)
  }

  // ---------- Dokter & jadwal ----------
  const bukaFormDokter = (dokter = null) =>
    setModal({
      jenis: 'dokter',
      baru: !dokter,
      target: dokter,
      isian: dokter
        ? { namadokter: dokter.namadokter, spesialisasi: dokter.spesialisasi || '', kode_poli: dokter.kode_poli || '', aktif: dokter.aktif }
        : { ...DOKTER_KOSONG, kode_poli: poliDokter !== 'all' ? poliDokter : '' },
      galat: {},
      galatUmum: '',
    })

  const simpanDokter = () =>
    simpanModal({
      periksa: periksaDokter,
      kirim: (m) =>
        m.baru ? api.post('/admin/dokter', bodyDokter(m.isian)) : api.put(`/admin/dokter/${encodeURIComponent(m.target.kodedokter)}`, bodyDokter(m.isian)),
      berhasil: (d) =>
        beriPesan(
          modal.baru ? 'Dokter ditambahkan' : 'Data dokter diperbarui',
          modal.baru ? `${d?.namadokter} (${d?.kodedokter}). Tambahkan jadwal praktiknya.` : `${d?.namadokter}${d?.aktif ? '' : ' sekarang nonaktif'}.`
        ),
    })

  const bukaFormJadwal = (dokter, jadwal = null) =>
    setModal({
      jenis: 'jadwal',
      baru: !jadwal,
      target: { dokter, jadwal },
      isian: jadwal
        ? { hari: String(jadwal.hari), jam_mulai: jadwal.jam_mulai, jam_selesai: jadwal.jam_selesai, kuota: jadwal.kuota ? String(jadwal.kuota) : '' }
        : { ...JADWAL_KOSONG, hari: String(data?.hariIni || 1) },
      galat: {},
      galatUmum: '',
    })

  const simpanJadwal = () =>
    simpanModal({
      periksa: periksaJadwal,
      kirim: (m) =>
        m.baru
          ? api.post(`/admin/dokter/${encodeURIComponent(m.target.dokter.kodedokter)}/jadwal`, bodyJadwal(m.isian))
          : api.put(`/admin/dokter/jadwal/${m.target.jadwal.id}`, bodyJadwal(m.isian)),
      berhasil: () => beriPesan(modal.baru ? 'Jadwal ditambahkan' : 'Jadwal diperbarui', 'Kiosk, Pendaftaran, dan Jadwal Dokter petugas langsung memakai jadwal ini.'),
    })

  const ekspor = () =>
    eksporTabel({
      format: 'xlsx',
      kolom: KOLOM_EKSPOR_POLI,
      baris: polies,
      namaBerkas: `poliklinik-${tanggalJakarta()}`,
      judul: `Daftar Poliklinik – ${tanggalJakarta()}`,
      namaLembar: 'Poliklinik',
    })

  const tombolTab = (kunci, label, jumlahItem) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === kunci}
      onClick={() => setTab(kunci)}
      className={`interaksi-rs rounded-xl px-4 py-2 text-sm font-extrabold ${
        tab === kunci ? 'bg-[#0D631B] text-white shadow-[0_2px_0_rgba(6,61,16,0.4)]' : 'border-[1.5px] border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      {label} <span className="ml-1 opacity-80">({jumlahItem})</span>
    </button>
  )

  return (
    <section className="space-y-5">
      <PesanMelayang pesan={pesan} onTutup={() => setPesan(null)} />

      <div className="kotak-timbul flex flex-wrap items-start justify-between gap-4 rounded-3xl p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PenandaKoneksi tersambung={tersambung} />
            <span className="text-xs font-semibold text-slate-500">{polies.length} unit layanan terdaftar</span>
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-800 sm:text-3xl">Manajemen Poliklinik</h1>
          <p className="mt-1 max-w-2xl text-sm font-medium text-slate-600">
            Pengaturan poliklinik, status buka/tutup, urutan Kiosk, serta dokter, jadwal praktik, dan kuota RS Ummu Hani.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={ekspor}
            disabled={!data}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-sky-800 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-sky-50 disabled:opacity-50"
          >
            Unduh Daftar Poli (Excel)
          </button>
          <button
            type="button"
            onClick={() => (tab === 'poli' ? bukaFormPoli() : bukaFormDokter())}
            disabled={!data}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:opacity-50"
          >
            {tab === 'poli' ? '+ Tambah Poliklinik' : '+ Tambah Dokter'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          ['POLI BEROPERASI', data ? `${jumlah.buka} / ${polies.length}` : '–', 'Poli', 'timbul-hijau', 'text-[#0D631B]'],
          ['TOTAL TIKET HARI INI', data ? jumlah.tiket : '–', 'Tiket', 'timbul-biru', 'text-sky-800'],
          ['SELESAI DI LOKET', data ? jumlah.selesai : '–', 'Pasien', 'timbul-abu', 'text-slate-800'],
          ['ANTRIAN MENUNGGU', data ? jumlah.menunggu : '–', 'Antrian', 'timbul-amber', 'text-amber-700'],
        ].map(([label, nilai, satuan, timbul, warna]) => (
          <div key={label} data-kartu={label} className={`kotak-timbul ${timbul} rounded-2xl p-5`}>
            <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">{label}</span>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className={`text-3xl font-black tabular-nums ${warna}`}>{nilai}</span>
              <span className="text-sm font-semibold text-slate-600">{satuan}</span>
            </div>
          </div>
        ))}
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="ml-4 text-red-500 hover:text-red-700">
            Tutup
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Bagian Manajemen Poli">
        {tombolTab('poli', 'Poliklinik', polies.length)}
        {tombolTab('dokter', 'Dokter & Jadwal Praktik', data?.dokter.length ?? 0)}
      </div>

      {muat.status === 'gagal' && !data ? (
        <KotakGagalMuat judul="Data poliklinik tidak dapat dimuat" pesan={muat.pesan} onCobaLagi={() => muatData()} testId="gagal-muat-poli" />
      ) : !data ? (
        <div className="kotak-timbul rounded-3xl px-6 py-10 text-center text-sm font-semibold text-slate-500">Memuat data poliklinik...</div>
      ) : tab === 'poli' ? (
        <>
          <div className="kotak-timbul flex flex-wrap items-center gap-3 rounded-2xl p-4">
            <input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              aria-label="Cari poli"
              placeholder="Cari nama poli atau kode..."
              className={`${KELAS_ISIAN} max-w-md min-w-64 flex-1`}
            />
            <select aria-label="Filter status poli" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={`${KELAS_ISIAN} w-56`}>
              <option value="all">Semua Status (Buka / Tutup)</option>
              <option value="buka">Buka</option>
              <option value="tutup">Tutup</option>
            </select>
            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs font-extrabold tracking-wider text-slate-500 uppercase">Aksi cepat:</span>
              <button
                type="button"
                onClick={() => setKonfirmasi({ jenis: 'semua', buka: true })}
                className="interaksi-rs rounded-xl bg-emerald-100 px-4 py-2 text-sm font-extrabold text-[#0D631B] hover:bg-emerald-200"
              >
                Buka Semua
              </button>
              <button
                type="button"
                onClick={() => setKonfirmasi({ jenis: 'semua', buka: false })}
                className="interaksi-rs rounded-xl bg-slate-200 px-4 py-2 text-sm font-extrabold text-slate-700 hover:bg-slate-300"
              >
                Tutup Semua
              </button>
            </div>
          </div>
          {(cari || filterStatus !== 'all') && (
            <p className="text-xs font-semibold text-slate-500">Hapus pencarian dan filter untuk mengubah urutan Kiosk.</p>
          )}
          <TabelPoli
            polies={polisTersaring}
            perPoli={perPoli}
            dokterPerPoli={dokterPerPoli}
            sibuk={sibuk}
            bisaGeser={!cari && filterStatus === 'all'}
            onBukaTutup={bukaTutup}
            onGeser={geser}
            onUbah={bukaFormPoli}
            onHapus={(poli) => setKonfirmasi({ jenis: 'hapusPoli', poli })}
          />
        </>
      ) : (
        <>
          <div className="kotak-timbul flex flex-wrap items-center gap-3 rounded-2xl p-4">
            <select aria-label="Filter poliklinik dokter" value={poliDokter} onChange={(e) => setPoliDokter(e.target.value)} className={`${KELAS_ISIAN} w-64`}>
              <option value="all">Semua Poliklinik</option>
              {polies.map((p) => (
                <option key={p.kode_poli} value={p.kode_poli}>
                  {p.poli}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={cariDokter}
              onChange={(e) => setCariDokter(e.target.value)}
              aria-label="Cari dokter"
              placeholder="Cari nama dokter atau kode..."
              className={`${KELAS_ISIAN} max-w-md min-w-64 flex-1`}
            />
            <p className="text-xs font-semibold text-slate-500">Petugas loket hanya menandai hadir/tidak hadir hari ini.</p>
          </div>
          <DaftarDokterJadwal
            dokter={dokterTersaring}
            onUbahDokter={bukaFormDokter}
            onTambahJadwal={(d) => bukaFormJadwal(d)}
            onUbahJadwal={(d, j) => bukaFormJadwal(d, j)}
            onHapusJadwal={(dokter, jadwal) => setKonfirmasi({ jenis: 'hapusJadwal', dokter, jadwal })}
          />
        </>
      )}

      {modal?.jenis === 'poli' && (
        <FormPoli
          isian={modal.isian}
          galat={modal.galat}
          galatUmum={modal.galatUmum}
          baru={modal.baru}
          menyimpan={modal.menyimpan}
          onUbah={ubahIsian}
          onSimpan={simpanPoli}
          onTutup={() => setModal(null)}
        />
      )}
      {modal?.jenis === 'dokter' && (
        <FormDokter
          isian={modal.isian}
          galat={modal.galat}
          galatUmum={modal.galatUmum}
          baru={modal.baru}
          polies={polies}
          menyimpan={modal.menyimpan}
          onUbah={ubahIsian}
          onSimpan={simpanDokter}
          onTutup={() => setModal(null)}
        />
      )}
      {modal?.jenis === 'jadwal' && (
        <FormJadwal
          isian={modal.isian}
          galat={modal.galat}
          galatUmum={modal.galatUmum}
          baru={modal.baru}
          namaDokter={modal.target.dokter.namadokter}
          menyimpan={modal.menyimpan}
          onUbah={ubahIsian}
          onSimpan={simpanJadwal}
          onTutup={() => setModal(null)}
        />
      )}

      {konfirmasi?.jenis === 'hapusPoli' && (
        <DialogKonfirmasi judul="Hapus Poliklinik?" labelYa="Ya, Hapus Poli" memproses={prosesKonfirmasi} onYa={konfirmasiYa} onBatal={() => setKonfirmasi(null)}>
          <p>
            <strong>{konfirmasi.poli.poli}</strong> akan dihapus dari Kiosk, Display, dan Pendaftaran. Tindakan ini tidak dapat
            dibatalkan.
          </p>
          <p className="mt-2 text-xs text-slate-500">Poli yang pernah punya antrian atau masih punya dokter tidak bisa dihapus – tutup saja poli itu.</p>
        </DialogKonfirmasi>
      )}
      {konfirmasi?.jenis === 'semua' && (
        <DialogKonfirmasi
          judul={konfirmasi.buka ? 'Buka semua poliklinik?' : 'Tutup semua poliklinik?'}
          labelYa={konfirmasi.buka ? 'Ya, Buka Semua' : 'Ya, Tutup Semua'}
          bahaya={!konfirmasi.buka}
          memproses={prosesKonfirmasi}
          onYa={konfirmasiYa}
          onBatal={() => setKonfirmasi(null)}
        >
          {konfirmasi.buka
            ? 'Semua poli akan bisa dipilih pasien di Kiosk (poli yang penuh tetap ditandai PENUH).'
            : 'Kiosk tidak akan menerima tiket baru untuk semua poli. Antrian yang sudah ada tetap bisa dipanggil di loket.'}
        </DialogKonfirmasi>
      )}
      {konfirmasi?.jenis === 'hapusJadwal' && (
        <DialogKonfirmasi judul="Hapus jadwal praktik?" labelYa="Ya, Hapus Jadwal" memproses={prosesKonfirmasi} onYa={konfirmasiYa} onBatal={() => setKonfirmasi(null)}>
          Jadwal <strong>{tulisanJadwal(konfirmasi.jadwal)}</strong> milik {konfirmasi.dokter.namadokter} akan dihapus. Kuota Kiosk untuk hari
          itu ikut berubah.
        </DialogKonfirmasi>
      )}
    </section>
  )
}
