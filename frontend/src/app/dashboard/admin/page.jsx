'use client'

import KotakGagalMuat, { pesanGagal } from '@/components/dashboard/KotakGagalMuat'
import PenandaKoneksi from '@/components/dashboard/PenandaKoneksi'
import { useSesi } from '@/components/dashboard/KerangkaDashboard'
import KartuRingkasanAdmin from '@/components/dashboard/admin/dashboard/KartuRingkasanAdmin'
import StatusOperasionalPoli from '@/components/dashboard/admin/dashboard/StatusOperasionalPoli'
import TiketTerbaru from '@/components/dashboard/admin/dashboard/TiketTerbaru'
import VolumeAntrianPoli from '@/components/dashboard/admin/dashboard/VolumeAntrianPoli'
import api, { sesiBerakhir } from '@/lib/api'
import { KOLOM_RINGKASAN, ringkasanHariIni, statusPoli, tiketTerbaru, volumePerPoli } from '@/lib/admin-dashboard'
import { gabungAntrian } from '@/lib/antrian-loket'
import { eksporTabel } from '@/lib/ekspor'
import { tanggalJakarta } from '@/lib/manajemen-antrian'
import { useSiaranDashboard } from '@/lib/useSiaranDashboard'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

// Dashboard Analitik & Monitoring Antrian (FR-06, Chat 10): ringkasan hari ini, volume per poli, status poli, dan
// tiket terbaru – real-time lewat Socket.io. Admin hanya memantau; panggilan tetap dari Panel Loket.
export default function AdminDashboardPage() {
  const { user } = useSesi()
  const [data, setData] = useState(null)
  const [muat, setMuat] = useState({ status: 'memuat' })
  const [memuat, setMemuat] = useState(false)
  const urutMuat = useRef(0)
  const timer = useRef(null)

  const muatData = useCallback(async ({ diam = false } = {}) => {
    const urut = ++urutMuat.current
    if (!diam) setMemuat(true)
    try {
      const [antrian, poli, dokter] = await Promise.all([
        api.get('/antrian'),
        api.get('/admin/poli'),
        api.get('/dokter').catch(() => null),
      ])
      if (urut !== urutMuat.current) return
      setData({
        antrian: Array.isArray(antrian.data?.data) ? antrian.data.data : [],
        poli: Array.isArray(poli.data?.data) ? poli.data.data : [],
        dokter: dokter?.data?.data?.dokter || [],
        tanggal: tanggalJakarta(),
      })
      setMuat({ status: 'siap' })
    } catch (err) {
      if (urut !== urutMuat.current || sesiBerakhir(err)) return
      console.error('Gagal memuat dashboard admin:', err)
      setMuat({ status: 'gagal', pesan: pesanGagal(err) })
    } finally {
      if (urut === urutMuat.current && !diam) setMemuat(false)
    }
  }, [])

  useEffect(() => {
    ;(async () => {
      await muatData()
    })()
    return () => clearTimeout(timer.current)
  }, [muatData])

  const muatNanti = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => muatData({ diam: true }), 600)
  }

  const tersambung = useSiaranDashboard({
    onMuatUlang: () => muatData({ diam: true }),
    onSiaran: (event, isi) => {
      if (event === 'queue:update' && isi?.queue?.tiketreg) {
        setData((lama) => (lama ? { ...lama, antrian: gabungAntrian(lama.antrian, isi.queue) } : lama))
      }
      muatNanti()
    },
  })

  const antrian = useMemo(() => data?.antrian || [], [data])
  const ringkas = useMemo(() => (data ? ringkasanHariIni(antrian) : null), [data, antrian])
  const volume = useMemo(() => volumePerPoli(antrian, data?.poli || []), [antrian, data])
  const status = useMemo(() => statusPoli(antrian, data?.poli || [], data?.dokter || []), [antrian, data])
  const terbaru = useMemo(() => tiketTerbaru(antrian), [antrian])

  const ekspor = () =>
    eksporTabel({
      format: 'xlsx',
      kolom: KOLOM_RINGKASAN,
      baris: volume,
      namaBerkas: `ringkasan-antrian-${data?.tanggal || tanggalJakarta()}`,
      judul: `Ringkasan Antrian per Poliklinik – ${data?.tanggal || ''}`,
      namaLembar: 'Ringkasan',
    })

  return (
    <section className="space-y-5">
      <div className="kotak-timbul flex flex-wrap items-start justify-between gap-4 rounded-3xl p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PenandaKoneksi tersambung={tersambung} />
            <span className="text-xs font-semibold text-slate-500">Diperbarui otomatis saat ada perubahan antrian</span>
          </div>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-800 sm:text-3xl">
            Dashboard Analitik &amp; Monitoring Antrian
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-600">
            Pusat pemantauan antrian seluruh poliklinik RS Ummu Hani hari ini
            {user?.namalengkap ? ` · Selamat bertugas, ${user.namalengkap}` : ''}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={ekspor}
            disabled={!data}
            className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 shadow-[0_2px_0_rgba(52,84,120,0.25)] hover:bg-slate-50 disabled:opacity-50"
          >
            Ekspor Ringkasan (Excel)
          </button>
          <button
            type="button"
            onClick={() => muatData()}
            disabled={memuat}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:opacity-50"
          >
            {memuat ? 'Memuat...' : 'Muat Ulang Data'}
          </button>
        </div>
      </div>

      {muat.status === 'gagal' && (
        <KotakGagalMuat
          judul="Data dashboard tidak dapat dimuat"
          pesan={data ? `${muat.pesan} Angka di bawah mungkin belum yang terbaru.` : muat.pesan}
          onCobaLagi={() => muatData()}
          memuat={memuat}
          testId="gagal-muat-dashboard"
        />
      )}

      <KartuRingkasanAdmin ringkas={ringkas} />

      {data && (
        <>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <VolumeAntrianPoli volume={volume} />
            </div>
            <div className="xl:col-span-2">
              <StatusOperasionalPoli status={status} />
            </div>
          </div>
          <TiketTerbaru tiket={terbaru} />
        </>
      )}
    </section>
  )
}
