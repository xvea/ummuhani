// Menu sidebar per role (CLAUDE.md "Halaman dan role", Figma Dashboard Panel Loket & Dashboard Admin).
// `siap: false` = halaman belum dibuat; menu tampil tetapi belum bisa diklik.
// Ubah menjadi `siap: true` ketika halamannya selesai dibuat.
export const MENU = {
  petugas: {
    judul: 'Menu Layanan',
    label: 'Petugas Loket',
    item: [
      { href: '/dashboard/petugas', label: 'Dashboard (Panel Loket)', ikon: 'dashboard', siap: true },
      { href: '/dashboard/petugas/pendaftaran', label: 'Pendaftaran Pasien', ikon: 'pendaftaran', siap: false },
      { href: '/dashboard/petugas/antrian', label: 'Manajemen Antrian', ikon: 'antrian', siap: false },
      { href: '/dashboard/petugas/jadwal-dokter', label: 'Jadwal Dokter', ikon: 'jadwal', siap: false },
    ],
  },
  admin: {
    judul: 'Menu Utama',
    label: 'Administrator',
    item: [
      { href: '/dashboard/admin', label: 'Dashboard', keterangan: 'Ikhtisar & Statistik Antrian', ikon: 'dashboard', siap: true },
      { href: '/dashboard/admin/rekap', label: 'Rekap Antrian', keterangan: 'Laporan & Analisis Waktu', ikon: 'rekap', siap: false },
      { href: '/dashboard/admin/poli', label: 'Manajemen Poli', keterangan: 'Pengaturan & Poliklinik', ikon: 'poli', siap: false },
      { href: '/dashboard/admin/pegawai', label: 'Manajemen Pegawai', keterangan: 'Kelola Petugas & Akses', ikon: 'pegawai', siap: false },
    ],
  },
}

// Menu aktif: alamat sama persis, atau sub-halaman dari menu selain Dashboard.
export function menuAktif(pathname, item, dashboardHref) {
  if (item.href === dashboardHref) return pathname === dashboardHref
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}

export function formatLoket(loket) {
  return loket ? `Loket ${String(loket).padStart(2, '0')}` : null
}
