import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'

export const metadata = { title: 'Panel Admin – Sistem Antrian RS Ummu Hani' }

export default function AdminLayout({ children }) {
  return <KerangkaDashboard role="admin">{children}</KerangkaDashboard>
}
