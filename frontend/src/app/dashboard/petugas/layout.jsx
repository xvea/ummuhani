import KerangkaDashboard from '@/components/dashboard/KerangkaDashboard'

export const metadata = { title: 'Panel Loket – Sistem Antrian RS Ummu Hani' }

export default function PetugasLayout({ children }) {
  return <KerangkaDashboard role="petugas">{children}</KerangkaDashboard>
}
