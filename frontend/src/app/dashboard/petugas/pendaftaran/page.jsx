'use client'

import PesanSementara from '@/components/PesanSementara'
import { useSesi } from '@/components/dashboard/KerangkaDashboard'
import { formatLoket } from '@/components/dashboard/menu'
import BuktiPendaftaranCetak from '@/components/dashboard/petugas/pendaftaran-pasien/BuktiPendaftaranCetak'
import InfoTiketDilayani from '@/components/dashboard/petugas/pendaftaran-pasien/InfoTiketDilayani'
import FormPoliDokter from '@/components/dashboard/petugas/pendaftaran-pasien/FormPoliDokter'
import FormIdentitasPasien from '@/components/dashboard/petugas/pendaftaran-pasien/FormIdentitasPasien'
import CariPasien from '@/components/dashboard/petugas/pendaftaran-pasien/CariPasien'
import TombolSimpanPendaftaran from '@/components/dashboard/petugas/pendaftaran-pasien/TombolSimpanPendaftaran'
import api, { sesiBerakhir } from '@/lib/api'
import { gabungAntrian } from '@/lib/antrian-loket'
import { susunBuktiPendaftaran } from '@/lib/bukti-pendaftaran'
import {
  IDENTITAS_KOSONG,
  isianDariPasien,
  isianPendaftaran,
  kunciTiket,
  nikLengkap,
  pemilikIdentitas,
  penjaminDariTiket,
  pesanKesalahan,
  tiketDilayaniLoket,
} from '@/lib/pendaftaran'
import { createKioskSocket, gabungRuang } from '@/lib/socket'
import { useCetakLembar } from '@/lib/useCetakLembar'
import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

function getTodayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
}

// Isian awal untuk tiket yang sedang dilayani: poli, penjamin, dan tanggal berobat mengikuti tiket (Keputusan 20 B–D).
// Tiket yang sudah pernah disimpan membawa dokter dan keterangannya, agar bisa dikoreksi (Keputusan 20 F).
function createInitialForm(tiket = null) {
  return {
    ...IDENTITAS_KOSONG,
    jenisPenjamin: penjaminDariTiket(tiket),
    poli: tiket?.poli || '',
    dokter: tiket?.dokter || '',
    tanggalBerobat: String(tiket?.tanggalberobat || '').slice(0, 10),
    keterangan: tiket?.keterangan || '',
  }
}

// Hasil cari yang cocok persis dengan nomor yang diketik (No. RM, NIK, No. BPJS) dipilih langsung;
// hasil cari nama selalu ditampilkan dulu agar petugas mencocokkan dengan KTP pasien.
function cocokNomor(pasien, kata) {
  const angka = kata.replace(/[\s.-]/g, '')
  if (!/^\d+$/.test(angka)) return false
  return pasien.norm === angka.padStart(6, '0') || pasien.nik === angka || pasien.no_bpjs === angka
}

export default function PendaftaranPasienPage() {
  const { user } = useSesi()
  const [mode, setMode] = useState('lama')
  const [kataCari, setKataCari] = useState('')
  const [searching, setSearching] = useState(false)
  const [hasilCari, setHasilCari] = useState(null)
  const [foundPatient, setFoundPatient] = useState(null)
  const [lookupError, setLookupError] = useState('')
  const [pemilikNik, setPemilikNik] = useState(null)
  // Nomor urut pencarian: jawaban pencarian lama (sebelum pindah tab/tiket) diabaikan.
  const urutCari = useRef(0)
  const [antrianDipanggil, setAntrianDipanggil] = useState([])
  const [memuatTiket, setMemuatTiket] = useState(true)
  const [galatTiket, setGalatTiket] = useState(false)
  const [dokter, setDokter] = useState({ poli: null, status: 'kosong', data: [] })
  const [form, setForm] = useState(() => createInitialForm())
  const [kunciTerakhir, setKunciTerakhir] = useState(null)
  const [todayIso, setTodayIso] = useState('')
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)
  // Pesan berhasil simpan: kotak melayang di kanan atas (terlihat walau halaman sedang digulir ke tombol Simpan).
  const [pesanSimpan, setPesanSimpan] = useState(null)
  // Dokter terpilih yang baru ditandai tidak hadir dari perangkat lain (F46): keterangan kuning.
  const [peringatanDokter, setPeringatanDokter] = useState('')
  const kotakGalat = useRef(null)
  const kunciDimuat = useRef(null)
  // Kunci simpan langsung saat tombol ditekan: klik ganda yang cepat tidak mengirim permintaan kedua.
  const simpanBerjalan = useRef(false)
  // Bukti dicetak setelah lembarnya tampil, bukan di tengah proses simpan (lihat useCetakLembar).
  const { lembar: bukti, cetak: setBukti } = useCetakLembar()

  useEffect(() => {
    const id = setTimeout(() => setTodayIso(getTodayIso()), 0)
    return () => clearTimeout(id)
  }, [])

  // Tiket berstatus dipanggil semua loket hari ini; yang dipakai hanya milik loket ini (F45).
  const muatTiket = useCallback(async () => {
    try {
      const res = await api.get('/antrian?status=called')
      setAntrianDipanggil(Array.isArray(res.data?.data) ? res.data.data : [])
      setGalatTiket(false)
    } catch (err) {
      // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
      if (!sesiBerakhir(err)) {
        console.error('Gagal memuat tiket yang sedang dilayani:', err)
        setGalatTiket(true)
      }
    } finally {
      setMemuatTiket(false)
    }
  }, [])

  const activeTicket = useMemo(() => tiketDilayaniLoket(antrianDipanggil, user), [antrianDipanggil, user])
  const kunci = kunciTiket(activeTicket)
  const poliTiket = activeTicket?.poli || null

  // Tiket berganti (atau selesai dilayani): formulir dikosongkan untuk pasien berikutnya.
  // Pesan terakhir (misalnya "tiket sudah selesai") tetap terlihat sampai ada pasien baru yang dilayani.
  if (kunci !== kunciTerakhir) {
    setKunciTerakhir(kunci)
    setForm(createInitialForm(activeTicket))
    setPeringatanDokter('')
    setMode('lama')
    setKataCari('')
    setHasilCari(null)
    setFoundPatient(null)
    setLookupError('')
    setPemilikNik(null)
    setSearching(false)
    if (kunci) {
      setFeedback(null)
      setPesanSimpan(null)
    }
  }

  // Jawaban pencarian yang dikirim untuk tiket sebelumnya diabaikan.
  useEffect(() => {
    urutCari.current += 1
  }, [kunci])

  // Tiket yang sudah didaftarkan (halaman dibuka lagi, atau setelah pindah perangkat): data pasiennya
  // langsung dibuka di Pasien Lama agar petugas bisa mengoreksi selama tiket masih dilayani.
  const normTiket = activeTicket?.norm || null
  useEffect(() => {
    if (kunciDimuat.current === kunci) return
    kunciDimuat.current = kunci
    if (!kunci || !normTiket) return
    const urut = ++urutCari.current
    ;(async () => {
      try {
        const res = await api.get(`/pasien/${encodeURIComponent(normTiket)}`)
        const pasien = res.data?.data
        if (urut !== urutCari.current || !pasien) return
        setFoundPatient(pasien)
        setKataCari(pasien.norm)
        setForm((prev) => ({ ...prev, ...isianDariPasien(pasien) }))
      } catch (err) {
        if (urut === urutCari.current && !sesiBerakhir(err)) {
          setLookupError('Data pasien tiket ini tidak dapat dibuka. Cari ulang dengan No. RM.')
        }
      }
    })()
  }, [kunci, normTiket])

  // Pesan galat dibawa ke layar: tombol Simpan ada di bawah, pesannya di atas formulir.
  useEffect(() => {
    if (feedback?.type === 'error') kotakGalat.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  }, [feedback])

  // Dokter poli tiket ini yang praktik hari ini. `poli` dicatat agar hasil poli lama tidak dipakai untuk tiket baru.
  const muatDokter = useCallback(async (kodePoli) => {
    if (!kodePoli) return
    try {
      const res = await api.get(`/poli/${encodeURIComponent(kodePoli)}/dokter-hari-ini`)
      const data = Array.isArray(res.data?.data?.dokter) ? res.data.data.dokter : []
      setDokter({ poli: kodePoli, status: 'siap', data })
      return data
    } catch (err) {
      if (!sesiBerakhir(err)) setDokter({ poli: kodePoli, status: 'gagal', data: [] })
      return null
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      await muatDokter(poliTiket)
    })()
  }, [poliTiket, muatDokter])

  const daftarDokter = useMemo(() => {
    if (!poliTiket) return { status: 'kosong', data: [] }
    if (dokter.poli !== poliTiket) return { status: 'memuat', data: [] }
    return dokter
  }, [dokter, poliTiket])

  // Halaman bisa disembunyikan Next.js (<Activity>) lalu tampil lagi: isian tetap, pesan lama tidak ikut muncul.
  useLayoutEffect(
    () => () => {
      setFeedback(null)
      setPesanSimpan(null)
      setSaving(false)
      setPeringatanDokter('')
      simpanBerjalan.current = false
    },
    []
  )

  // Socket.io: tiket dipanggil/selesai di Panel Loket (perangkat mana pun) langsung terlihat di sini.
  // Setelah koneksi putus lalu tersambung lagi, tiket dan jadwal dokter dimuat ulang.
  const poliRef = useRef(poliTiket)
  const dokterDipilihRef = useRef(form.dokter)
  useEffect(() => {
    poliRef.current = poliTiket
  }, [poliTiket])
  useEffect(() => {
    dokterDipilihRef.current = form.dokter
  }, [form.dokter])

  useEffect(() => {
    let active = true
    let timer = null
    ;(async () => {
      if (active) await muatTiket()
    })()
    const muatUlangNanti = () => {
      clearTimeout(timer)
      timer = setTimeout(() => active && muatTiket(), 400)
    }

    const socket = createKioskSocket()
    const lepasRuang = gabungRuang(socket, null, () => {
      if (!active) return
      muatTiket()
      muatDokter(poliRef.current)
    })
    const handleQueueUpdate = ({ queue }) => {
      if (!queue?.tiketreg) return
      setAntrianDipanggil((prev) => gabungAntrian(prev, queue))
      muatUlangNanti()
    }
    // Kehadiran/jadwal dokter poli tiket ini diubah dari perangkat lain (Jadwal Dokter, Admin): daftar dokter dimuat
    // ulang; dokter terpilih yang menjadi tidak hadir dikosongkan dengan keterangan kuning (F46).
    const handlePoliStatus = async (payload = {}) => {
      const kodePoli = poliRef.current
      if (!active || !kodePoli) return
      if (payload.poli?.kode_poli && payload.poli.kode_poli !== kodePoli) return
      const data = await muatDokter(kodePoli)
      const dipilih = dokterDipilihRef.current
      if (!active || !data || !dipilih) return
      const terpilih = data.find((d) => d.kodedokter === dipilih)
      if (terpilih?.hadir) return
      setForm((prev) => (prev.dokter === dipilih ? { ...prev, dokter: '' } : prev))
      setPeringatanDokter(
        `${terpilih?.namadokter || 'Dokter yang dipilih'} ${
          terpilih ? 'baru saja ditandai tidak hadir hari ini' : 'tidak lagi praktik hari ini'
        }. Pilihan dokter dikosongkan – pilih dokter lain atau biarkan dokter jaga poliklinik.`
      )
    }
    socket.on('queue:update', handleQueueUpdate)
    socket.on('poli:status', handlePoliStatus)

    return () => {
      active = false
      clearTimeout(timer)
      lepasRuang()
      socket.off('queue:update', handleQueueUpdate)
      socket.off('poli:status', handlePoliStatus)
      socket.disconnect()
    }
  }, [muatTiket, muatDokter])

  const loketLabel = formatLoket(user?.loket) || 'Loket 01'
  const terkunci = !activeTicket

  // Pasien Baru: NIK 16 digit yang sudah terdaftar langsung diberi tahu, sebelum petugas mengisi seluruh formulir.
  const periksaNik = async (nilai) => {
    const nik = nikLengkap(nilai)
    const urut = ++urutCari.current
    setPemilikNik(null)
    if (!nik) return
    try {
      const res = await api.get('/pasien', { params: { cari: nik } })
      const pemilik = (res.data?.data?.pasien || []).find((p) => p.nik === nik)
      if (urut === urutCari.current && pemilik) setPemilikNik({ norm: pemilik.norm, nama: pemilik.nama, field: 'nik' })
    } catch {
      // Pemeriksaan awal saja; Backend tetap menolak NIK ganda saat disimpan.
    }
  }

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (field === 'dokter') setPeringatanDokter('')
    if (field === 'nik' && mode === 'baru') periksaNik(value)
  }

  const pilihPasien = (pasien) => {
    setFoundPatient(pasien)
    setLookupError('')
    setForm((prev) => ({ ...prev, ...isianDariPasien(pasien) }))
  }

  // Pindah tab Pasien Lama/Baru mengosongkan data pasien tab sebelumnya (Keputusan 20).
  const gantiMode = (nextMode) => {
    if (nextMode === mode) return
    urutCari.current += 1
    setMode(nextMode)
    setForm((prev) => ({ ...prev, ...IDENTITAS_KOSONG }))
    setKataCari('')
    setHasilCari(null)
    setFoundPatient(null)
    setLookupError('')
    setPemilikNik(null)
    setSearching(false)
    setFeedback(null)
    setPesanSimpan(null)
  }

  const handleSearchPatient = async () => {
    const kata = kataCari.trim()
    if (!kata || terkunci) return
    const urut = ++urutCari.current

    setSearching(true)
    setLookupError('')
    setHasilCari(null)
    setFoundPatient(null)
    setForm((prev) => ({ ...prev, ...IDENTITAS_KOSONG }))

    try {
      const res = await api.get('/pasien', { params: { cari: kata } })
      if (urut !== urutCari.current) return
      const pasien = Array.isArray(res.data?.data?.pasien) ? res.data.data.pasien : []
      setHasilCari({ kata, pasien, lebih: Boolean(res.data?.data?.lebih) })
      if (pasien.length === 1 && cocokNomor(pasien[0], kata)) pilihPasien(pasien[0])
    } catch (err) {
      if (urut === urutCari.current && !sesiBerakhir(err)) {
        setLookupError(pesanKesalahan(err, 'Pencarian pasien gagal. Coba lagi.').pesan)
      }
    } finally {
      if (urut === urutCari.current) setSearching(false)
    }
  }

  const gantiPasien = () => {
    setFoundPatient(null)
    setForm((prev) => ({ ...prev, ...IDENTITAS_KOSONG }))
  }

  // Dari peringatan NIK terdaftar: pindah ke Pasien Lama dan buka data pasien itu.
  const bukaPasienLama = async (norm) => {
    const urut = ++urutCari.current
    setMode('lama')
    setForm((prev) => ({ ...prev, ...IDENTITAS_KOSONG }))
    setKataCari(norm)
    setHasilCari(null)
    setFoundPatient(null)
    setPemilikNik(null)
    setFeedback(null)
    setLookupError('')
    try {
      const res = await api.get(`/pasien/${encodeURIComponent(norm)}`)
      if (urut === urutCari.current && res.data?.data) {
        setHasilCari({ kata: norm, pasien: [res.data.data], lebih: false })
        pilihPasien(res.data.data)
      }
    } catch (err) {
      if (urut === urutCari.current && !sesiBerakhir(err)) {
        setLookupError(pesanKesalahan(err, 'Data pasien tidak dapat dibuka. Cari ulang dengan No. RM.').pesan)
      }
    }
  }

  const handleReset = () => {
    urutCari.current += 1
    setForm(createInitialForm(activeTicket))
    setKataCari('')
    setHasilCari(null)
    setFoundPatient(null)
    setLookupError('')
    setPemilikNik(null)
    setSearching(false)
    setFeedback(null)
  }

  const handleSubmit = async (shouldPrint) => {
    if (simpanBerjalan.current) return
    setFeedback(null)
    if (!activeTicket) {
      setFeedback({ type: 'error', message: 'Belum ada pasien yang sedang dilayani loket ini. Panggil nomor di Panel Loket.' })
      return
    }
    if (mode === 'lama' && !form.norm) {
      setFeedback({ type: 'error', message: 'Cari pasien lama lalu pilih pasiennya terlebih dahulu, atau pilih tab Pasien Baru.' })
      return
    }

    simpanBerjalan.current = true
    setSaving(true)
    const tiket = activeTicket
    try {
      const res = await api.put(
        `/antrian/${encodeURIComponent(tiket.tiketreg)}/pendaftaran`,
        isianPendaftaran(form, mode)
      )
      const hasil = res.data?.data || {}
      const pasien = hasil.pasien?.norm ? hasil.pasien : null
      const norm = pasien?.norm || form.norm
      const namaDokter = hasil.dokterRef?.namadokter || ''
      // Data pasien dari Backend (sudah dirapikan, misalnya spasi NIK dibuang) menggantikan isian.
      const isianTersimpan = { ...form, ...(pasien ? isianDariPasien(pasien) : { norm }) }
      setForm(isianTersimpan)
      setAntrianDipanggil((prev) => gabungAntrian(prev, hasil))
      // Pasien baru yang sudah tersimpan kini pasien lama: koreksi berikutnya memperbarui pasien yang sama.
      if (pasien) {
        urutCari.current += 1
        setMode('lama')
        setFoundPatient(pasien)
        setKataCari(pasien.norm)
        setHasilCari(null)
        setPemilikNik(null)
        setLookupError('')
      }
      setPesanSimpan({
        id: Date.now(),
        judul: hasil.pasien_baru ? 'Pasien baru terdaftar' : 'Pendaftaran tersimpan',
        detail: `${hasil.pasien_baru ? 'Pasien baru terdaftar' : 'Data pendaftaran tersimpan'} dengan No. RM ${norm} untuk tiket ${tiket.tiketreg}.`,
      })

      if (shouldPrint) {
        setBukti(
          susunBuktiPendaftaran({
            form: { ...isianTersimpan, dokter: namaDokter },
            poli: hasil.poliRef || tiket.poliRef,
            tiket: { ...tiket, ...hasil },
            loket: loketLabel,
            petugas: user?.namalengkap,
            pasienBaru: Boolean(hasil.pasien_baru),
            tanggalHariIni: todayIso,
          })
        )
      }
    } catch (err) {
      if (!sesiBerakhir(err)) {
        const { pesan, rincian } = pesanKesalahan(err)
        const pemilik = pemilikIdentitas(err)
        setFeedback({
          type: 'error',
          message: pesan,
          rincian,
          aksi: pemilik ? { label: `Buka di Pasien Lama (No. RM ${pemilik.norm})`, norm: pemilik.norm } : null,
        })
        // Status tiket atau kehadiran dokter mungkin berubah: muat ulang agar tampilan sesuai Backend.
        if (err?.response?.status === 409) {
          muatTiket()
          muatDokter(tiket.poli)
        }
      }
    } finally {
      simpanBerjalan.current = false
      setSaving(false)
    }
  }

  return (
    <section className="space-y-5">
      <InfoTiketDilayani
        activeTicket={activeTicket}
        loketLabel={loketLabel}
        memuat={memuatTiket}
        gagal={galatTiket}
        onMuatUlang={muatTiket}
      />

      {pesanSimpan && (
        <PesanSementara
          key={pesanSimpan.id}
          durasi={8000}
          onTutup={() => setPesanSimpan(null)}
          className="fixed top-20 right-8 z-30 w-[28rem] max-w-[calc(100vw-4rem)]"
        >
          {(tutup) => (
            <div
              data-testid="pesan-simpan"
              className="kotak-timbul timbul-hijau flex items-start gap-3 rounded-2xl px-4 py-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.22)]"
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#0D631B]">
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" d="M5 13l4 4L19 7" />
                </svg>
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-extrabold text-slate-800">{pesanSimpan.judul}</p>
                <p className="mt-0.5 text-slate-700">{pesanSimpan.detail}</p>
                <p className="mt-1 text-xs font-semibold text-slate-600">
                  Data masih bisa dikoreksi selama tiket dilayani. Setelah pasien diarahkan ke poli,{' '}
                  <Link href="/dashboard/petugas" className="font-extrabold text-[#0D631B] underline underline-offset-2">
                    Selesaikan di Panel Loket
                  </Link>
                  .
                </p>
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

      {feedback && (
        <div
          ref={kotakGalat}
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-[#0D631B]'
          }`}
        >
          <div className="space-y-2">
            <p>{feedback.message}</p>
            {feedback.rincian?.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 font-semibold">
                {feedback.rincian.map((teks) => (
                  <li key={teks}>{teks}</li>
                ))}
              </ul>
            )}
            {feedback.aksi && (
              <button
                type="button"
                onClick={() => bukaPasienLama(feedback.aksi.norm)}
                className="interaksi-rs rounded-lg bg-[#0D631B] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#094a14]"
              >
                {feedback.aksi.label}
              </button>
            )}
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="ml-4 opacity-75 hover:opacity-100">
            Tutup
          </button>
        </div>
      )}

      {/* Tanpa tiket yang sedang dilayani, seluruh isian terkunci: data pendaftaran selalu milik satu tiket. */}
      <fieldset disabled={terkunci} aria-disabled={terkunci} className={`min-w-0 space-y-5 ${terkunci ? 'opacity-60' : ''}`}>
        <CariPasien
          mode={mode}
          onModeChange={gantiMode}
          kataCari={kataCari}
          onKataCariChange={setKataCari}
          onSearch={handleSearchPatient}
          searching={searching}
          hasilCari={hasilCari}
          onPilih={pilihPasien}
          foundPatient={foundPatient}
          onGantiPasien={gantiPasien}
          lookupError={lookupError}
          pemilikNik={pemilikNik}
          onBukaPasienLama={bukaPasienLama}
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <FormIdentitasPasien form={form} todayIso={todayIso} onChange={handleFieldChange} mode={mode} />
          <FormPoliDokter
            form={form}
            namaPoli={activeTicket?.poliRef?.poli || activeTicket?.poli}
            daftarDokter={daftarDokter}
            peringatanDokter={peringatanDokter}
            onChange={handleFieldChange}
          />
        </div>
      </fieldset>

      <TombolSimpanPendaftaran
        activeTicket={activeTicket}
        loketLabel={loketLabel}
        petugasName={user?.namalengkap}
        saving={saving}
        terkunci={terkunci}
        onReset={handleReset}
        onSaveOnly={() => handleSubmit(false)}
        onSaveAndPrint={() => handleSubmit(true)}
      />

      <BuktiPendaftaranCetak bukti={bukti} />
    </section>
  )
}
