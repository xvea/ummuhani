'use client'

import PesanSementara from '@/components/PesanSementara'
import { useSesi } from '@/components/dashboard/KerangkaDashboard'
import { formatLoket } from '@/components/dashboard/menu'
import KendaliTiketAktif from '@/components/dashboard/petugas/panel-loket/KendaliTiketAktif'
import InfoPanggilanSuara from '@/components/dashboard/petugas/panel-loket/InfoPanggilanSuara'
import StatistikLoket from '@/components/dashboard/petugas/panel-loket/StatistikLoket'
import RekapAntrianCetak from '@/components/dashboard/petugas/panel-loket/RekapAntrianCetak'
import DaftarAntrianHariIni from '@/components/dashboard/petugas/panel-loket/DaftarAntrianHariIni'
import api, { sesiBerakhir } from '@/lib/api'
import { gabungAntrian, milikLoketIni, pesanAksi } from '@/lib/antrian-loket'
import { hitungRataPelayanan, targetPelayananDetik } from '@/lib/pelayanan'
import { susunRekapAntrian } from '@/lib/rekap-antrian'
import { useCetakLembar } from '@/lib/useCetakLembar'
import { createKioskSocket, gabungRuang } from '@/lib/socket'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

// Aksi yang bisa membuat nomor dilewati kembali ke antrean (hitungan "kembali setelah N pasien" berubah).
const AKSI_HITUNG_ULANG = ['call', 'skip', 'cancel', 'return']

export default function PanelLoketPage() {
  const { user } = useSesi()
  const [queues, setQueues] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(null)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [pesan, setPesan] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const { lembar: rekap, cetak: cetakRekap } = useCetakLembar()
  // Kunci aksi langsung saat tombol ditekan: klik ganda yang cepat tidak mengirim permintaan kedua
  // (tombol baru terkunci setelah tampilan diperbarui, klik kedua bisa lebih dulu terkirim).
  const aksiBerjalan = useRef(false)

  // Daftar antrean bersama semua poli hari ini. `diam` = tanpa ikon muat (pembaruan di latar belakang).
  const fetchQueues = useCallback(async ({ diam = false } = {}) => {
    if (!diam) setLoading(true)
    try {
      const res = await api.get('/antrian')
      const rows = Array.isArray(res.data?.data) ? res.data.data : []
      setQueues(rows)
      return rows
    } catch (err) {
      // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
      if (!sesiBerakhir(err)) console.error('Gagal memuat daftar antrian loket:', err)
      return null
    } finally {
      if (!diam) setLoading(false)
    }
  }, [])

  // Halaman bisa disembunyikan Next.js (<Activity>) lalu tampil lagi: pesan dan error lama tidak ikut muncul kembali.
  useLayoutEffect(
    () => () => {
      setPesan(null)
      setErrorMsg('')
      setActionLoading(null)
      aksiBerjalan.current = false
    },
    []
  )

  // Socket.io real-time: perangkat petugas otomatis masuk ruang petugas dari sesi login (antrean semua poli).
  // Setelah koneksi putus lalu tersambung lagi, data yang terlewat dimuat ulang (F18).
  useEffect(() => {
    let active = true
    let timer = null
    ;(async () => {
      if (active) await fetchQueues()
    })()

    const muatUlangNanti = () => {
      clearTimeout(timer)
      timer = setTimeout(() => active && fetchQueues({ diam: true }), 400)
    }

    const socket = createKioskSocket()
    const lepasRuang = gabungRuang(socket, null, () => active && fetchQueues({ diam: true }))

    const handleQueueUpdate = ({ queue, actionType }) => {
      if (!queue?.tiketreg) return
      setQueues((prev) => gabungAntrian(prev, queue))
      if (AKSI_HITUNG_ULANG.includes(actionType)) muatUlangNanti()
    }
    const muatPoli = () => fetchQueues({ diam: true })

    socket.on('queue:update', handleQueueUpdate)
    socket.on('poli:update', muatPoli)
    socket.on('poli:status', muatPoli)

    return () => {
      active = false
      clearTimeout(timer)
      lepasRuang()
      socket.off('queue:update', handleQueueUpdate)
      socket.off('poli:update', muatPoli)
      socket.off('poli:status', muatPoli)
      socket.disconnect()
    }
  }, [fetchQueues])

  // "Sedang Dilayani" hanya nomor milik loket ini; nomor yang dipanggil loket lain tetap tampil di daftar.
  const activeTicket = useMemo(
    () => queues.find((q) => q.status_pendaftaran === 'called' && milikLoketIni(q, user)) || null,
    [queues, user]
  )

  const waitingQueues = useMemo(() => queues.filter((q) => q.status_pendaftaran === 'waiting'), [queues])

  const stats = useMemo(
    () => ({
      total: queues.length,
      waiting: waitingQueues.length,
      done: queues.filter((q) => q.status_pendaftaran === 'done').length,
      skipped: queues.filter((q) => q.status_pendaftaran === 'skipped').length,
      batal: queues.filter((q) => q.status_pendaftaran === 'cancelled').length,
      // Rata lama pelayanan loket: dipanggil (task2) -> Selesai (task3), dibandingkan dengan target RS (F29, U12).
      rataPelayanan: hitungRataPelayanan(queues),
      targetPelayananDetik: targetPelayananDetik(),
    }),
    [queues, waitingQueues.length]
  )

  const loketLabel = formatLoket(user?.loket) || 'Loket 01'

  const runAction = async (type, requestFn) => {
    if (aksiBerjalan.current) return
    aksiBerjalan.current = true
    setActionLoading(type)
    setErrorMsg('')
    try {
      const res = await requestFn()
      let updated = res.data?.data
      if (updated?.tiketreg) {
        setQueues((prev) => gabungAntrian(prev, updated))
        if (type === 'call' || type === 'recall' || type === 'langsung') setBannerDismissed(false)
      }
      // Muat ulang di latar belakang: hitungan nomor dilewati dan nomor yang kembali ke antrean ikut diperbarui.
      const rows = await fetchQueues({ diam: true })
      if (type === 'skip' && updated?.tiketreg) updated = rows?.find((q) => q.tiketreg === updated.tiketreg) || updated
      const isi = pesanAksi(type, updated, { loket: loketLabel })
      if (isi) setPesan({ ...isi, id: Date.now() })
    } catch (err) {
      if (!sesiBerakhir(err)) setErrorMsg(err?.response?.data?.message || 'Gagal memproses aksi antrian.')
    } finally {
      aksiBerjalan.current = false
      setActionLoading(null)
    }
  }

  // Panggil Berikutnya dari antrean bersama: Backend memilih tiket menunggu paling awal dari semua poli.
  const handleCallNext = () => runAction('call', () => api.post('/antrian/panggil', {}))

  const handleRecall = () => {
    if (!activeTicket?.tiketreg) return
    runAction('recall', () => api.post(`/antrian/${encodeURIComponent(activeTicket.tiketreg)}/panggil-ulang`))
  }

  const handleSkip = () => {
    if (!activeTicket?.tiketreg) return
    runAction('skip', () => api.post(`/antrian/${encodeURIComponent(activeTicket.tiketreg)}/lewati`))
  }

  const handleFinish = () => {
    if (!activeTicket?.tiketreg) return
    runAction('done', () => api.post(`/antrian/${encodeURIComponent(activeTicket.tiketreg)}/selesai`))
  }

  // Pasien yang nomornya dilewati datang ke loket (Keputusan 21).
  const handleCallDirect = (tiketreg) =>
    runAction('langsung', () => api.post(`/antrian/${encodeURIComponent(tiketreg)}/panggil-langsung`))

  return (
    <section className="space-y-5">
      <div className="sr-only">
        <h1>Dashboard Panel Loket</h1>
        <p>Selamat bertugas{user?.namalengkap ? `, ${user.namalengkap}` : ''}.</p>
      </div>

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
              className={`kotak-timbul ${pesan.jenis === 'amber' ? 'timbul-amber' : 'timbul-hijau'} flex items-start gap-3 rounded-2xl px-4 py-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.22)]`}
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  pesan.jenis === 'amber' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-[#0D631B]'
                }`}
              >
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

      <InfoPanggilanSuara
        activeTicket={activeTicket}
        loketLabel={loketLabel}
        waitingCount={waitingQueues.length}
        dilewatiCount={stats.skipped}
        dismissed={bannerDismissed}
        onDismiss={() => setBannerDismissed(true)}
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

      <StatistikLoket stats={stats} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-5">
          <KendaliTiketAktif
            activeTicket={activeTicket}
            loketLabel={loketLabel}
            waitingCount={waitingQueues.length}
            actionLoading={actionLoading}
            onRecall={handleRecall}
            onSkip={handleSkip}
            onFinish={handleFinish}
            onCallNext={handleCallNext}
          />
        </div>

        <div className="xl:col-span-7">
          <DaftarAntrianHariIni
            queues={queues}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onRefresh={() => fetchQueues()}
            loading={loading}
            user={user}
            onCallDirect={handleCallDirect}
            bisaPanggilLangsung={!activeTicket && !actionLoading}
            actionLoading={actionLoading}
            onPrint={() => cetakRekap(susunRekapAntrian({ antrian: queues, loket: loketLabel, petugas: user?.namalengkap }))}
          />
        </div>
      </div>
      <RekapAntrianCetak rekap={rekap} />
    </section>
  )
}
