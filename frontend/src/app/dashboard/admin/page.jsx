'use client'

import { useSesi } from '@/components/dashboard/KerangkaDashboard'

// Isi Dashboard Analitik & Monitoring Antrian dibuat pada tahap Dashboard Admin (FR-06).
export default function AdminDashboardPage() {
  const { user } = useSesi()
  return (
    <section>
      <h1 className="text-2xl font-extrabold text-slate-800">Dashboard Analitik &amp; Monitoring Antrian</h1>
      <p className="mt-1 text-sm text-slate-500">
        Selamat datang{user?.namalengkap ? `, ${user.namalengkap}` : ''}.
      </p>
    </section>
  )
}
