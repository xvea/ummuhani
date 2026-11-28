import DashboardShell from '@/components/dashboard/DashboardShell'

export const metadata = { title: 'Panel Loket – Sistem Antrian RS Ummu Hani' }

export default function PetugasLayout({ children }) {
  return <DashboardShell role="petugas">{children}</DashboardShell>
}
