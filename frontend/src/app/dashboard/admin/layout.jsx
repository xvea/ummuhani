import DashboardShell from '@/components/dashboard/DashboardShell'

export const metadata = { title: 'Panel Admin – Sistem Antrian RS Ummu Hani' }

export default function AdminLayout({ children }) {
  return <DashboardShell role="admin">{children}</DashboardShell>
}
