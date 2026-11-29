'use client'

import DisplaySyncFooterCard from '@/components/dashboard/petugas/jadwaldokter/DisplaySyncFooterCard'
import DoctorScheduleFilterBar from '@/components/dashboard/petugas/jadwaldokter/DoctorScheduleFilterBar'
import DoctorScheduleHeroBanner from '@/components/dashboard/petugas/jadwaldokter/DoctorScheduleHeroBanner'
import DoctorScheduleTable from '@/components/dashboard/petugas/jadwaldokter/DoctorScheduleTable'
import api, { sesiBerakhir } from '@/lib/api'
import { createKioskSocket } from '@/lib/socket'
import { useCallback, useEffect, useMemo, useState } from 'react'

const INDONESIAN_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

function mapPoliesToDoctorSchedules(polies, displayMap) {
  return polies.map((poli, idx) => {
    const isOpen = poli.aktifonline === 1 || poli.aktifonline === true
    const used = displayMap[poli.kode_poli]?.totalAntrianHariIni || 0
    return {
      id: poli.kode_poli,
      kode: `DOK-${String(idx + 1).padStart(3, '0')}`,
      nama: poli.namadokter || `Dokter ${poli.poli}`,
      spesialis: poli.deskripsi || `Spesialis ${poli.poli}`,
      kodePoli: poli.kode_poli,
      namaPoli: poli.poli,
      jamOperasional: '08:00 - 14:00 WIB',
      jamPraktik: isOpen ? '08:00 - 12:00 WIB' : 'Jadwal Tutup',
      hariLabel: 'Senin - Sabtu',
      days: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
      hadir: isOpen,
      kuota: Number(poli.kuota) || 30,
      terpakai: used,
    }
  })
}

export default function JadwalDokterPage() {
  const [polies, setPolies] = useState([])
  const [schedules, setSchedules] = useState([])
  const [selectedDay, setSelectedDay] = useState('Semua Hari')
  const [todayName, setTodayName] = useState('')
  const [poliFilter, setPoliFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [viewMode, setViewMode] = useState('table')
  const [searchQuery, setSearchQuery] = useState('')
  const [showAddModal, setShowAddModal] = useState(false)
  const [newDoc, setNewDoc] = useState({ nama: '', spesialis: '', kodePoli: '', jamPraktik: '08:00 - 12:00 WIB' })

  useEffect(() => {
    const id = setTimeout(() => {
      const dayIdx = new Date().getDay()
      setTodayName(INDONESIAN_DAYS[dayIdx] || '')
    }, 0)
    return () => clearTimeout(id)
  }, [])

  const fetchSchedules = useCallback(async () => {
    try {
      const [poliRes, displayRes] = await Promise.all([
        api.get('/poli'),
        api.get('/antrian/display').catch(() => ({ data: { data: { polies: [] } } })),
      ])
      const poliList = Array.isArray(poliRes.data?.data) ? poliRes.data.data : []
      const displayList = Array.isArray(displayRes.data?.data?.polies) ? displayRes.data.data.polies : []
      const displayMap = Object.fromEntries(displayList.map((d) => [d.kode_poli, d]))

      setPolies(poliList)
      setSchedules(mapPoliesToDoctorSchedules(poliList, displayMap))
    } catch (err) {
      // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
      if (!sesiBerakhir(err)) console.error('Gagal memuat jadwal dokter:', err)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      if (active) await fetchSchedules()
    })()

    const socket = createKioskSocket()
    socket.on('poli:update', fetchSchedules)
    socket.on('poli:status', fetchSchedules)

    return () => {
      active = false
      socket.off('poli:update', fetchSchedules)
      socket.off('poli:status', fetchSchedules)
      socket.disconnect()
    }
  }, [fetchSchedules])

  const handleTogglePresence = (id) => {
    setSchedules((prev) => prev.map((item) => (item.id === id ? { ...item, hadir: !item.hadir } : item)))
  }

  const handleAddDoctor = (e) => {
    e.preventDefault()
    if (!newDoc.nama.trim()) return
    const matchedPoli = polies.find((p) => p.kode_poli === newDoc.kodePoli) || polies[0]
    const nextItem = {
      id: `custom-${schedules.length + 1}`,
      kode: `DOK-${String(schedules.length + 1).padStart(3, '0')}`,
      nama: newDoc.nama.trim(),
      spesialis: newDoc.spesialis.trim() || 'Dokter Spesialis',
      kodePoli: matchedPoli?.kode_poli || 'UMUM',
      namaPoli: matchedPoli?.poli || 'Poli Umum',
      jamOperasional: '08:00 - 14:00 WIB',
      jamPraktik: newDoc.jamPraktik || '08:00 - 12:00 WIB',
      hariLabel: 'Senin - Sabtu',
      days: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
      hadir: true,
      kuota: Number(matchedPoli?.kuota) || 30,
      terpakai: 0,
    }
    setSchedules((prev) => [nextItem, ...prev])
    setNewDoc({ nama: '', spesialis: '', kodePoli: '', jamPraktik: '08:00 - 12:00 WIB' })
    setShowAddModal(false)
  }

  const filtered = useMemo(() => {
    const qText = searchQuery.trim().toLowerCase()
    return schedules.filter((doc) => {
      if (selectedDay !== 'Semua Hari' && !doc.days.includes(selectedDay)) return false
      if (poliFilter !== 'all' && doc.kodePoli !== poliFilter) return false
      if (statusFilter === 'hadir' && !doc.hadir) return false
      if (statusFilter === 'tidak_hadir' && doc.hadir) return false
      if (qText) {
        const match =
          doc.nama.toLowerCase().includes(qText) ||
          doc.spesialis.toLowerCase().includes(qText) ||
          doc.kode.toLowerCase().includes(qText)
        if (!match) return false
      }
      return true
    })
  }, [schedules, selectedDay, poliFilter, statusFilter, searchQuery])

  const activeDoctors = schedules.filter((s) => s.hadir).length
  const activePolies = polies.filter((p) => p.aktifonline === 1 || p.aktifonline === true).length

  return (
    <section className="space-y-5">
      <DoctorScheduleHeroBanner
        activeDoctors={activeDoctors}
        totalDoctors={schedules.length}
        activePolies={activePolies}
        onAddClick={() => setShowAddModal(true)}
      />

      <DoctorScheduleFilterBar
        selectedDay={selectedDay}
        todayName={todayName}
        onDayChange={setSelectedDay}
        poliFilter={poliFilter}
        onPoliFilterChange={setPoliFilter}
        polies={polies}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <DoctorScheduleTable items={filtered} viewMode={viewMode} onTogglePresence={handleTogglePresence} />

      <DisplaySyncFooterCard />

      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form onSubmit={handleAddDoctor} className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-black text-slate-800">Tambah Dokter / Jadwal Praktik</h3>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Nama Dokter *</label>
              <input
                type="text"
                required
                value={newDoc.nama}
                onChange={(e) => setNewDoc((p) => ({ ...p, nama: e.target.value }))}
                placeholder="dr. Farhan, Sp.PD"
                className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3.5 py-2 text-sm font-semibold outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Spesialisasi</label>
              <input
                type="text"
                value={newDoc.spesialis}
                onChange={(e) => setNewDoc((p) => ({ ...p, spesialis: e.target.value }))}
                placeholder="Spesialis Penyakit Dalam"
                className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3.5 py-2 text-sm font-semibold outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Poliklinik</label>
              <select
                value={newDoc.kodePoli}
                onChange={(e) => setNewDoc((p) => ({ ...p, kodePoli: e.target.value }))}
                className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white shadow-inner px-3.5 py-2 text-sm font-semibold outline-none focus:border-emerald-600"
              >
                {polies.map((p) => (
                  <option key={p.kode_poli} value={p.kode_poli}>
                    {p.poli}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0D631B] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#094a14]"
              >
                Simpan Jadwal
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
