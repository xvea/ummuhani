'use client'

import { useSesi } from '@/components/dashboard/DashboardShell'

// Isi Panel Loket (Panggil, Panggil Ulang, Lewati, Selesai) dibuat pada tahap Panel Loket (FR-03).
export default function PanelLoketPage() {
  const { user } = useSesi()
  return (
    <section>
      <h1 className="text-2xl font-extrabold text-slate-800">Dashboard Panel Loket</h1>
      <p className="mt-1 text-sm text-slate-500">
        Selamat bertugas{user?.namalengkap ? `, ${user.namalengkap}` : ''}.
      </p>
    </section>
  )
}
