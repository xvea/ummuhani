import localFont from 'next/font/local'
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
    // suppressHydrationWarning: skrip tema dashboard (src/lib/tema.js) sengaja memasang data-tema di <html> sebelum
    // React aktif agar tidak berkedip; atribut itu memang berbeda dari HTML server. Hanya berlaku untuk elemen <html>.
    <html lang="id" className={`${plusJakartaSans.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
