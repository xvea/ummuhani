import DashboardShell from '@/components/dashboard/DashboardShell'
import { SKRIP_TEMA_AWAL } from '@/lib/tema'

export const metadata = { title: 'Panel Loket – Sistem Antrian RS Ummu Hani' }

export default function PetugasLayout({ children }) {
  return (
    <>
      {/* Pasang tema tersimpan sebelum halaman tampil agar tidak berkedip terang. */}
      <script dangerouslySetInnerHTML={{ __html: SKRIP_TEMA_AWAL }} />
      <DashboardShell role="petugas">{children}</DashboardShell>
    </>
  )
}
