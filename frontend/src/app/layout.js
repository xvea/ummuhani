import localFont from 'next/font/local'
import { SKRIP_TEMA_AWAL } from '@/lib/tema'
import './globals.css'

// Font disimpan di dalam proyek agar build tetap berjalan di jaringan LAN rumah sakit tanpa internet.
// Plus Jakarta Sans sesuai Design System Figma (lisensi SIL Open Font License, lihat fonts/OFL.txt).
const plusJakartaSans = localFont({
  src: './fonts/PlusJakartaSans-Variable.woff2',
  variable: '--font-plus-jakarta-sans',
  weight: '200 800',
  display: 'swap',
})

export const metadata = {
  title: 'Sistem Antrian RS Ummu Hani',
  description: 'Sistem antrian pasien RS Ummu Hani Purbalingga',
}

export default function RootLayout({ children }) {
  return (
    // suppressHydrationWarning: skrip tema dashboard (di bawah) sengaja memasang data-tema di <html> sebelum React aktif
    // agar tidak berkedip; atribut itu memang berbeda dari HTML server. Hanya berlaku untuk elemen <html>.
    <html lang="id" className={`${plusJakartaSans.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Tema dashboard dipasang sebelum halaman tampil agar tidak berkedip. Diletakkan di root layout karena layout
            ini hanya dibuat sekali (tidak dibuat ulang saat pindah halaman), sehingga skrip tidak dirender ulang React. */}
        <script dangerouslySetInnerHTML={{ __html: SKRIP_TEMA_AWAL }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
