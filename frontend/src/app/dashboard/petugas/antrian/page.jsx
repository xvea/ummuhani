'use client'

import { useSesi } from '@/components/dashboard/DashboardShell'
import { formatLoket } from '@/components/dashboard/menu'
import DisplayAudioFooterBar from '@/components/dashboard/petugas/manajemenantrian/DisplayAudioFooterBar'
import QueueDataTable from '@/components/dashboard/petugas/manajemenantrian/QueueDataTable'
import QueueFilterToolbar from '@/components/dashboard/petugas/manajemenantrian/QueueFilterToolbar'
import QueueManagementHeader from '@/components/dashboard/petugas/manajemenantrian/QueueManagementHeader'
import QueueStatsCards from '@/components/dashboard/petugas/manajemenantrian/QueueStatsCards'
import api, { sesiBerakhir } from '@/lib/api'
import { createKioskSocket } from '@/lib/socket'
import { useCallback, useEffect, useMemo, useState } from 'react'

const PAGE_SIZE = 10

export default function ManajemenAntrianPage() {
  const { user } = useSesi()
  const [queues, setQueues] = useState([])
  const [polies, setPolies] = useState([])
  const [loading, setLoading] = useState(true)
  const [calling, setCalling] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const [searchQuery, setSearchQuery] = useState('')
  const [poliFilter, setPoliFilter] = useState('all')
  const [penjaminFilter, setPenjaminFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState('asc')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const id = setTimeout(() => {
      setDateFilter(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }))
    }, 0)
    return () => clearTimeout(id)
  }, [])

  const fetchData = useCallback(async (tanggal) => {
    setLoading(true)
    try {
      const antrianUrl = tanggal ? `/antrian?tanggal=${encodeURIComponent(tanggal)}` : '/antrian'
      const [antrianRes, poliRes] = await Promise.all([api.get(antrianUrl), api.get('/poli')])
      setQueues(Array.isArray(antrianRes.data?.data) ? antrianRes.data.data : [])
      setPolies(Array.isArray(poliRes.data?.data) ? poliRes.data.data : [])
    } catch (err) {
      // Sesi berakhir: halaman sedang dialihkan ke login, tidak perlu ditulis sebagai error.
      if (!sesiBerakhir(err)) console.error('Gagal memuat manajemen antrian:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      if (active) await fetchData(dateFilter)
    })()

    const socket = createKioskSocket()
    const handleQueueUpdate = ({ queue }) => {
      if (!queue?.tiketreg) return
      setQueues((prev) => {
        const idx = prev.findIndex((item) => item.tiketreg === queue.tiketreg)
        if (idx === -1) return [...prev, queue]
        const next = [...prev]
        next[idx] = { ...next[idx], ...queue }
        return next
      })
    }

    socket.on('queue:update', handleQueueUpdate)
    return () => {
      active = false
      socket.off('queue:update', handleQueueUpdate)
      socket.disconnect()
    }
  }, [dateFilter, fetchData])

  const counts = useMemo(
    () => ({
      all: queues.length,
      waiting: queues.filter((q) => q.status_pendaftaran === 'waiting').length,
      called: queues.filter((q) => q.status_pendaftaran === 'called').length,
      done: queues.filter((q) => q.status_pendaftaran === 'done').length,
      skipped: queues.filter((q) => q.status_pendaftaran === 'skipped').length,
    }),
    [queues]
  )

  const filtered = useMemo(() => {
    const qText = searchQuery.trim().toLowerCase()
    const list = queues.filter((row) => {
      if (poliFilter !== 'all' && row.poli !== poliFilter) return false
      if (penjaminFilter !== 'all' && (row.jenisantrian || 'Umum').toLowerCase() !== penjaminFilter.toLowerCase()) {
        return false
      }
      if (statusFilter !== 'all' && row.status_pendaftaran !== statusFilter) return false
      if (qText) {
        const match =
          String(row.tiketreg || '').toLowerCase().includes(qText) ||
          String(row.norm || '').toLowerCase().includes(qText) ||
          String(row.pasien?.nama || '').toLowerCase().includes(qText)
        if (!match) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      const cmp = String(a.jamdatang || '').localeCompare(String(b.jamdatang || ''))
      return sortOrder === 'asc' ? cmp : -cmp
    })
  }, [queues, poliFilter, penjaminFilter, statusFilter, searchQuery, sortOrder])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const handleExportCsv = () => {
    const header = ['No Antrian', 'No RM', 'Nama Pasien', 'Poli', 'Penjamin', 'Status', 'Jam Datang']
    const csvRows = [
      header.join(','),
      ...filtered.map((r) =>
        [
          r.tiketreg || '',
          r.norm || '',
          `"${String(r.pasien?.nama || 'Pasien Pendaftaran').replaceAll('"', '""')}"`,
          `"${String(r.poliRef?.poli || r.poli || '').replaceAll('"', '""')}"`,
          r.jenisantrian || 'Umum',
          r.status_pendaftaran || '',
          r.jamdatang || '',
        ].join(',')
      ),
    ]
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `antrian-${dateFilter || 'hari-ini'}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleCallNext = async () => {
    const targetPoli =
      (poliFilter !== 'all' ? poliFilter : null) ||
      queues.find((q) => q.status_pendaftaran === 'waiting')?.poli ||
      (user?.poli ? String(user.poli).split(',')[0].trim() : null)

    if (!targetPoli) {
      setErrorMsg('Tidak ada antrian menunggu untuk dipanggil.')
      return
    }

    setCalling(true)
    setErrorMsg('')
    try {
      await api.post('/antrian/panggil', { poli: targetPoli })
      await fetchData(dateFilter)
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Gagal memanggil antrian berikutnya.')
    } finally {
      setCalling(false)
    }
  }

  const openPoliCount = polies.filter((p) => p.aktifonline === 1 || p.aktifonline === true).length
  const loketLabel = formatLoket(user?.loket) || 'Loket 01'

  return (
    <section className="space-y-5">
      <QueueManagementHeader
        openPoliCount={openPoliCount}
        onExportCsv={handleExportCsv}
        onRefresh={() => fetchData(dateFilter)}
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

      <QueueStatsCards
        stats={{
          total: counts.all,
          called: counts.called,
          waiting: counts.waiting,
          done: counts.done,
        }}
      />

      <QueueFilterToolbar
        searchQuery={searchQuery}
        onSearchChange={(v) => {
          setSearchQuery(v)
          setPage(1)
        }}
        poliFilter={poliFilter}
        onPoliFilterChange={(v) => {
          setPoliFilter(v)
          setPage(1)
        }}
        polies={polies}
        penjaminFilter={penjaminFilter}
        onPenjaminFilterChange={(v) => {
          setPenjaminFilter(v)
          setPage(1)
        }}
        dateFilter={dateFilter}
        onDateFilterChange={(v) => {
          setDateFilter(v)
          setPage(1)
        }}
        statusFilter={statusFilter}
        onStatusFilterChange={(v) => {
          setStatusFilter(v)
          setPage(1)
        }}
        sortOrder={sortOrder}
        onSortOrderChange={setSortOrder}
        counts={counts}
      />

      <QueueDataTable
        rows={paginatedRows}
        page={safePage}
        totalPages={totalPages}
        totalCount={filtered.length}
        onPageChange={setPage}
      />

      <DisplayAudioFooterBar loketLabel={loketLabel} />
    </section>
  )
}
