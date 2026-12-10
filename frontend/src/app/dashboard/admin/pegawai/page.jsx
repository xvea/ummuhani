'use client'

import DialogKonfirmasi from '@/components/dashboard/DialogKonfirmasi'
import KotakGagalMuat, { pesanGagal } from '@/components/dashboard/KotakGagalMuat'
import PesanMelayang from '@/components/dashboard/PesanMelayang'
import { useSesi } from '@/components/dashboard/KerangkaDashboard'
import { KELAS_ISIAN_DASAR } from '@/components/dashboard/admin/IsianForm'
import FormAkun from '@/components/dashboard/admin/manajemen-pegawai/FormAkun'
import TabelAkun from '@/components/dashboard/admin/manajemen-pegawai/TabelAkun'
import api, { sesiBerakhir } from '@/lib/api'
import { eksporTabel } from '@/lib/ekspor'
import { tanggalJakarta } from '@/lib/manajemen-antrian'
import { AKUN_KOSONG, bodyAkun, isianDariAkun, KOLOM_EKSPOR_AKUN, labelPeran, periksaAkun, ringkasanAkun, saringAkun } from '@/lib/manajemen-pegawai'
import { galatDariBackend } from '@/lib/manajemen-poli'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

const PER_HALAMAN = 10

// Manajemen Pegawai & Petugas Loket (FR-07, AD #10): tambah, ubah (nama, NIP, loket, ganti password), aktif/nonaktif,
// hapus akun Petugas Loket dan Administrator. Admin tidak bisa menonaktifkan/menghapus akunnya sendiri dan minimal satu
// Administrator aktif selalu tersisa; petugas yang pernah melayani antrian cukup dinonaktifkan agar Rekap tetap lengkap.
export default function ManajemenPegawaiPage() {
  const { user } = useSesi()
  const [akun, setAkun] = useState(null)
  const [muat, setMuat] = useState({ status: 'memuat' })
  const [cari, setCari] = useState('')
  const [status, setStatus] = useState('all')
  const [peran, setPeran] = useState('all')
  const [halaman, setHalaman] = useState(1)
  const [modal, setModal] = useState(null)
  const [konfirmasi, setKonfirmasi] = useState(null)
  const [proses, setProses] = useState(false)
  const [sibuk, setSibuk] = useState(null)
  const [pesan, setPesan] = useState(null)
  const [errorMsg, setErrorMsg] = useState('')
  const aksiBerjalan = useRef(false)
  const urutMuat = useRef(0)

  const muatData = useCallback(async () => {
    const urut = ++urutMuat.current
    try {
      const res = await api.get('/admin/users')
      if (urut !== urutMuat.current) return
      setAkun(Array.isArray(res.data?.data) ? res.data.data : [])
      setMuat({ status: 'siap' })
    } catch (err) {
      if (urut !== urutMuat.current || sesiBerakhir(err)) return
      console.error('Gagal memuat akun pegawai:', err)
      setMuat({ status: 'gagal', pesan: pesanGagal(err) })
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      await muatData()
    })()
  }, [muatData])

  useLayoutEffect(
    () => () => {
      setModal(null)
      setKonfirmasi(null)
      setPesan(null)
      setErrorMsg('')
      setSibuk(null)
      setProses(false)
      aksiBerjalan.current = false
    },
    []
  )

  const daftar = useMemo(() => akun || [], [akun])
  const ringkas = useMemo(() => ringkasanAkun(daftar), [daftar])
  const tersaring = useMemo(() => saringAkun(daftar, { cari, status, peran }), [daftar, cari, status, peran])
  const jumlahHalaman = Math.max(1, Math.ceil(tersaring.length / PER_HALAMAN))
  const aman = Math.min(halaman, jumlahHalaman)
  const tampil = tersaring.slice((aman - 1) * PER_HALAMAN, aman * PER_HALAMAN)
  const beriPesan = (judul, detail, jenis = 'hijau') => setPesan({ id: Date.now(), judul, detail, jenis })
  const ubahFilter = (setter) => (e) => {
    setter(e.target.value)
    setHalaman(1)
  }

  const bukaForm = (a = null) => setModal({ baru: !a, isian: a ? isianDariAkun(a) : { ...AKUN_KOSONG }, galat: {}, galatUmum: '' })
  const ubahIsian = (nama, nilai) =>
    setModal((m) => ({ ...m, isian: { ...m.isian, [nama]: nilai }, galat: { ...m.galat, [nama]: undefined } }))

  const simpan = async () => {
    const galat = periksaAkun(modal.isian, { baru: modal.baru })
    if (Object.keys(galat).length) {
      setModal((m) => ({ ...m, galat, galatUmum: 'Periksa kembali isian yang ditandai merah.' }))
      return
    }
    if (aksiBerjalan.current) return
    aksiBerjalan.current = true
    setModal((m) => ({ ...m, menyimpan: true, galatUmum: '' }))
    const { baru, isian } = modal
    try {
      const res = baru
        ? await api.post('/admin/users', bodyAkun(isian, { baru: true }))
        : await api.put(`/admin/users/${encodeURIComponent(isian.login)}`, bodyAkun(isian, { baru: false }))
      setModal(null)
      const a = res.data?.data
      const sendiri = isian.login === user?.login
      beriPesan(
        baru ? `${labelPeran(a?.grupuser)} ditambahkan` : 'Akun diperbarui',
        baru
          ? `${a?.namalengkap} bisa login sebagai ${labelPeran(a?.grupuser)} dengan username ${a?.login}.`
          : isian.password
            ? sendiri
              ? 'Password Anda diganti. Pakai password baru saat login berikutnya.'
              : `Password ${a?.namalengkap} diganti; akun itu perlu login ulang.`
            : `${a?.namalengkap} diperbarui.`
      )
      await muatData()
    } catch (err) {
      if (sesiBerakhir(err)) return
      const { pesan: p, isian: galatIsian } = galatDariBackend(err)
      setModal((m) => (m ? { ...m, menyimpan: false, galat: { ...m.galat, ...galatIsian }, galatUmum: p } : m))
    } finally {
      aksiBerjalan.current = false
    }
  }

  const jalankan = async (fn, kunci = null) => {
    if (aksiBerjalan.current) return
    aksiBerjalan.current = true
    if (kunci) setSibuk(kunci)
    setProses(true)
    setErrorMsg('')
    try {
      await fn()
      await muatData()
    } catch (err) {
      if (!sesiBerakhir(err)) setErrorMsg(galatDariBackend(err).pesan)
    } finally {
      aksiBerjalan.current = false
      setSibuk(null)
      setProses(false)
      setKonfirmasi(null)
    }
  }

  const ubahAktif = (a) => {
    if (a.aktif === 1) {
      setKonfirmasi({ jenis: 'nonaktif', akun: a })
      return
    }
    jalankan(async () => {
      await api.put(`/admin/users/${encodeURIComponent(a.login)}`, { aktif: 1 })
      beriPesan('Akun diaktifkan', `${a.namalengkap} bisa login kembali.`)
    }, a.login)
  }

  const konfirmasiYa = () => {
    const { jenis, akun: a } = konfirmasi
    if (jenis === 'nonaktif') {
      jalankan(async () => {
        await api.put(`/admin/users/${encodeURIComponent(a.login)}`, { aktif: 0 })
        beriPesan('Akun dinonaktifkan', `${a.namalengkap} tidak bisa login; sesi yang sedang berjalan diakhiri.`, 'amber')
      }, a.login)
    } else {
      jalankan(async () => {
        await api.delete(`/admin/users/${encodeURIComponent(a.login)}`)
        beriPesan('Akun dihapus', `Akun ${a.login} sudah dihapus.`)
      }, a.login)
    }
  }

  const ekspor = () =>
    eksporTabel({
      format: 'xlsx',
      kolom: KOLOM_EKSPOR_AKUN,
      baris: tersaring,
      namaBerkas: `akun-pegawai-${tanggalJakarta()}`,
      judul: `Rekap Akun Pegawai – ${tanggalJakarta()}`,
      namaLembar: 'Akun Pegawai',
    })

  return (
    <section className="space-y-5">
      <PesanMelayang pesan={pesan} onTutup={() => setPesan(null)} />

      <div className="kotak-timbul flex flex-wrap items-start justify-between gap-4 rounded-3xl p-6">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-800 sm:text-3xl">Manajemen Pegawai &amp; Petugas Loket</h1>
          <p className="mt-1 max-w-2xl text-sm font-medium text-slate-600">
            Kelola akun Petugas Loket dan Administrator: data diri, nomor loket, password, dan status aktif.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={ekspor}
            disabled={!akun}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-sky-800 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-sky-50 disabled:opacity-50"
          >
            Ekspor Rekap Akun (Excel)
          </button>
          <button
            type="button"
            onClick={() => bukaForm()}
            disabled={!akun}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:opacity-50"
          >
            + Tambah Akun Baru
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[
          ['TOTAL AKUN PETUGAS', ringkas.petugas, 'Akun', 'timbul-abu', 'text-slate-800'],
          ['PETUGAS AKTIF', ringkas.aktif, 'Petugas', 'timbul-hijau', 'text-[#0D631B]'],
          ['PETUGAS NONAKTIF', ringkas.nonaktif, 'Akun', 'timbul-amber', 'text-amber-700'],
          ['ADMINISTRATOR', ringkas.admin, 'Pengelola', 'timbul-biru', 'text-sky-800'],
        ].map(([label, nilai, satuan, timbul, warna]) => (
          <div key={label} data-kartu={label} className={`kotak-timbul ${timbul} rounded-2xl p-5`}>
            <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">{label}</span>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className={`text-3xl font-black tabular-nums ${warna}`}>{akun ? nilai : '–'}</span>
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

      <div className="kotak-timbul flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <input
          type="search"
          value={cari}
          onChange={ubahFilter(setCari)}
          placeholder="Cari nama petugas, NIP, atau username..."
          className={`${KELAS_ISIAN_DASAR} min-w-64 flex-1`}
        />
        <select aria-label="Status akun" value={status} onChange={ubahFilter(setStatus)} className={`${KELAS_ISIAN_DASAR} w-48`}>
          <option value="all">Status: Semua</option>
          <option value="aktif">Aktif</option>
          <option value="nonaktif">Nonaktif</option>
        </select>
        <select aria-label="Peran" value={peran} onChange={ubahFilter(setPeran)} className={`${KELAS_ISIAN_DASAR} w-48`}>
          <option value="all">Peran: Semua</option>
          <option value="petugas">Petugas Loket</option>
          <option value="admin">Administrator</option>
        </select>
        <button
          type="button"
          onClick={() => {
            setCari('')
            setStatus('all')
            setPeran('all')
            setHalaman(1)
          }}
          className="interaksi-rs rounded-xl px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100"
        >
          Reset
        </button>
      </div>

      {muat.status === 'gagal' && !akun ? (
        <KotakGagalMuat judul="Data akun tidak dapat dimuat" pesan={muat.pesan} onCobaLagi={() => muatData()} testId="gagal-muat-pegawai" />
      ) : !akun ? (
        <div className="kotak-timbul rounded-3xl px-6 py-10 text-center text-sm font-semibold text-slate-500">Memuat data akun...</div>
      ) : (
        <>
          <TabelAkun akun={tampil} loginSaya={user?.login} sibuk={sibuk} onUbah={bukaForm} onAktif={ubahAktif} onHapus={(a) => setKonfirmasi({ jenis: 'hapus', akun: a })} />
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-slate-500">
            <span>
              Menampilkan <strong>{tampil.length}</strong> dari <strong>{tersaring.length}</strong> akun pegawai terdaftar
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
        </>
      )}

      {modal && (
        <FormAkun
          isian={modal.isian}
          galat={modal.galat}
          galatUmum={modal.galatUmum}
          baru={modal.baru}
          sendiri={!modal.baru && modal.isian.login === user?.login}
          menyimpan={modal.menyimpan}
          onUbah={ubahIsian}
          onSimpan={simpan}
          onTutup={() => setModal(null)}
        />
      )}
      {konfirmasi?.jenis === 'nonaktif' && (
        <DialogKonfirmasi
          judul={`Nonaktifkan akun ${konfirmasi.akun.grupuser === 'admin' ? 'Administrator' : 'petugas'}?`}
          labelYa="Ya, Nonaktifkan"
          bahaya={false}
          memproses={proses}
          onYa={konfirmasiYa}
          onBatal={() => setKonfirmasi(null)}
        >
          <strong>{konfirmasi.akun.namalengkap}</strong> tidak bisa login, dan sesi yang sedang dipakai{konfirmasi.akun.grupuser === 'admin' ? '' : ' di loket'} langsung berakhir. Akun bisa diaktifkan lagi kapan saja.
        </DialogKonfirmasi>
      )}
      {konfirmasi?.jenis === 'hapus' && (
        <DialogKonfirmasi judul={`Hapus akun ${konfirmasi.akun.grupuser === 'admin' ? 'Administrator' : 'petugas'}?`} labelYa="Ya, Hapus Akun" memproses={proses} onYa={konfirmasiYa} onBatal={() => setKonfirmasi(null)}>
          Akun <strong>{konfirmasi.akun.login}</strong> ({konfirmasi.akun.namalengkap}) akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
        </DialogKonfirmasi>
      )}
    </section>
  )
}
