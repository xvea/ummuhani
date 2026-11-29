'use client'

import { useSesi } from '@/components/dashboard/DashboardShell'
import { formatLoket } from '@/components/dashboard/menu'
import ActiveTicketControlCard from '@/components/dashboard/petugas/panelloket/ActiveTicketControlCard'
import AudioCallBanner from '@/components/dashboard/petugas/panelloket/AudioCallBanner'
import BpjsSepStatusCard from '@/components/dashboard/petugas/panelloket/BpjsSepStatusCard'
import LoketStatsCards from '@/components/dashboard/petugas/panelloket/LoketStatsCards'
import TodayQueueGridCard from '@/components/dashboard/petugas/panelloket/TodayQueueGridCard'
import api, { sesiBerakhir } from '@/lib/api'
import { createKioskSocket } from '@/lib/socket'
import { useCallback, useEffect, useMemo, useState } from 'react'

function computeAvgServiceLabel(queues) {
  const durations = queues
    .map((q) => {
      const start = q.task?.task3 || q.waktu_dipanggil
      const end = q.task?.task5 || q.task?.task2
      if (!start || !end) return null
      const diffSec = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000))
      return Number.isFinite(diffSec) ? diffSec : null
    })
    .filter((v) => v !== null)

  if (durations.length === 0) return '00:00'
  const avgSec = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
  const mins = String(Math.floor(avgSec / 60)).padStart(2, '0')
  const secs = String(avgSec % 60).padStart(2, '0')
  return `${mins}:${secs}`
}

export default function PanelLoketPage() {
  const { user } = useSesi()
  const [queues, setQueues] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(null)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const userPoli = user?.poli || ''
  const assignedPolies = useMemo(() => {
    if (!userPoli) return []
    return String(userPoli)
      .split(',')
      .map((p) => p.trim().toUpperCase())
      .filter(Boolean)
  }, [userPoli])

  const fetchQueues = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/antrian')
      const rows = res.data?.data || []
      setQueues(Array.isArray(rows) ? rows : [])
    } catch (err) {
      // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
      if (!sesiBerakhir(err)) console.error('Gagal memuat daftar antrian loket:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Socket.io Real-time (join poli tugas petugas + room:global, tanpa polling interval)
  useEffect(() => {
    let active = true
    ;(async () => {
      if (active) await fetchQueues()
    })()

    const socket = createKioskSocket()

    const handleConnect = () => {
      assignedPolies.forEach((kode) => socket.emit('join:loket', kode))
      fetchQueues()
    }

    const handleQueueUpdate = ({ queue }) => {
      if (!queue?.tiketreg) return
      if (assignedPolies.length > 0 && !assignedPolies.includes(String(queue.poli || '').toUpperCase())) return

      setQueues((prev) => {
        const idx = prev.findIndex((item) => item.tiketreg === queue.tiketreg)
        if (idx === -1) return [...prev, queue]
        const next = [...prev]
        next[idx] = { ...next[idx], ...queue }
        return next
      })
    }

    socket.on('connect', handleConnect)
    socket.on('queue:update', handleQueueUpdate)
    socket.on('poli:update', fetchQueues)
    socket.on('poli:status', fetchQueues)

    return () => {
      active = false
      socket.off('connect', handleConnect)
      socket.off('queue:update', handleQueueUpdate)
      socket.off('poli:update', fetchQueues)
      socket.off('poli:status', fetchQueues)
      socket.disconnect()
    }
  }, [assignedPolies, fetchQueues])

  const activeTicket = useMemo(
    () => queues.find((q) => q.status_pendaftaran === 'called') || null,
    [queues]
  )

  const waitingQueues = useMemo(
    () => queues.filter((q) => q.status_pendaftaran === 'waiting'),
    [queues]
  )

  const stats = useMemo(
    () => ({
      total: queues.length,
      waiting: waitingQueues.length,
      done: queues.filter((q) => q.status_pendaftaran === 'done').length,
      skipped: queues.filter((q) => q.status_pendaftaran === 'skipped').length,
      avgServiceLabel: computeAvgServiceLabel(queues),
    }),
    [queues, waitingQueues.length]
  )

  const loketLabel = formatLoket(user?.loket) || 'Loket 01'

  const runAction = async (type, requestFn) => {
    setActionLoading(type)
    setErrorMsg('')
    try {
      const res = await requestFn()
      const updated = res.data?.data
      if (updated?.tiketreg) {
        setQueues((prev) => {
          const idx = prev.findIndex((item) => item.tiketreg === updated.tiketreg)
          if (idx === -1) return [...prev, updated]
          const next = [...prev]
          next[idx] = { ...next[idx], ...updated }
          return next
        })
        if (type === 'call' || type === 'recall') {
          setBannerDismissed(false)
        }
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Gagal memproses aksi antrian.')
    } finally {
      setActionLoading(null)
    }
  }

  const handleCallNext = () => {
    const targetPoli = waitingQueues[0]?.poli || assignedPolies[0]
    if (!targetPoli) {
      setErrorMsg('Tidak ada antrian menunggu pada poli penugasan Anda.')
      return
    }
    runAction('call', () => api.post('/antrian/panggil', { poli: targetPoli }))
  }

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

  return (
    <section className="space-y-5">
      <div className="sr-only">
        <h1>Dashboard Panel Loket</h1>
        <p>Selamat bertugas{user?.namalengkap ? `, ${user.namalengkap}` : ''}.</p>
      </div>

      <AudioCallBanner
        activeTicket={activeTicket}
        loketLabel={loketLabel}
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

      <LoketStatsCards stats={stats} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-5">
          <ActiveTicketControlCard
            activeTicket={activeTicket}
            loketLabel={loketLabel}
            waitingCount={waitingQueues.length}
            actionLoading={actionLoading}
            onRecall={handleRecall}
            onSkip={handleSkip}
            onFinish={handleFinish}
            onCallNext={handleCallNext}
          />
          <BpjsSepStatusCard />
        </div>

        <div className="xl:col-span-7">
          <TodayQueueGridCard
            queues={queues}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onRefresh={fetchQueues}
            loading={loading}
          />
        </div>
      </div>
    </section>
  )
}
