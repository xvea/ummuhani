import { redirect } from 'next/navigation'

// Halaman utama diarahkan ke login petugas/admin.
// Kiosk dan Display TV dibuka langsung lewat alamatnya masing-masing (/kiosk, /display).
export default function Home() {
  redirect('/login')
}
