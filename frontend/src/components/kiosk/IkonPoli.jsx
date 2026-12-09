import { jenisIkonPoli } from '@/lib/kiosk'

// Ikon kartu poli di Kiosk. Setiap jenis poli punya gambar dan warna sendiri agar pasien lansia mudah membedakan
// poli tanpa harus membaca seluruh nama. Jenis ditentukan dari nama poli (jenisIkonPoli), jadi poli baru dari Admin
// otomatis mendapat ikon yang cocok atau ikon cadangan.
const GAMBAR = {
  // Stetoskop
  umum: (
    <>
      <path d="M5 3v5a5 5 0 0 0 10 0V3" />
      <path d="M10 13v2a5 5 0 0 0 10 0v-2" />
      <circle cx="20" cy="11" r="2" />
    </>
  ),
  // Lambung
  dalam: (
    <>
      <path d="M8 2v4c0 1.2-.9 2-2 2.9C4.6 10.1 4 11.6 4 13.5A7.5 7.5 0 0 0 11.5 21h1A7.5 7.5 0 0 0 20 13.5c0-2.2-1.6-3.5-3.5-3.5-1.4 0-2.2.8-3.3.8C11.6 10.8 11 9.6 11 8V2" />
      <path d="M15.5 20l1.5 2" />
    </>
  ),
  // Wajah bayi
  anak: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8" />
      <path d="M9 10h.01M15 10h.01" />
      <path d="M12 3a2.5 2.5 0 0 0 0 5" />
    </>
  ),
  // Ibu hamil
  kandungan: (
    <>
      <circle cx="11" cy="4" r="2" />
      <path d="M9 22v-6l-1-1V9.5A2.5 2.5 0 0 1 10.5 7h1A2.5 2.5 0 0 1 14 9v1.5a3.5 3.5 0 0 1 0 6.5V22" />
    </>
  ),
  // Gigi
  gigi: (
    <path d="M7 3C4.2 3 2.5 5.2 2.5 8c0 2.8 1.4 5.2 2.8 7.5 1 1.7 1.8 5.5 3 5.5s1.6-3.5 2.6-3.5h2.2c1 0 1.4 3.5 2.6 3.5s2-3.8 3-5.5c1.4-2.3 2.8-4.7 2.8-7.5 0-2.8-1.7-5-4.5-5-1.9 0-3.3 1-5 1s-3.1-1-5-1z" />
  ),
  // Mata
  mata: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  // Telinga
  tht: (
    <>
      <path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0" />
      <path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4" />
    </>
  ),
  // Jantung dengan garis denyut
  jantung: (
    <>
      <path d="M19.5 13.6 12 21l-7.5-7.4A5 5 0 1 1 12 7a5 5 0 1 1 7.5 6.6z" />
      <path d="M3.5 12h4l2-3 3 6 2-3h6" />
    </>
  ),
  // Paru-paru
  paru: (
    <>
      <path d="M12 3v9" />
      <path d="M12 9c-1 1-2.5 1.5-3.5 1.5" />
      <path d="M12 9c1 1 2.5 1.5 3.5 1.5" />
      <path d="M8.5 6C5.5 6 3 10.5 3 15.5 3 18.5 4.5 20 6.5 20 8.5 20 10 18.5 10 16V9.5" />
      <path d="M15.5 6c3 0 5.5 4.5 5.5 9.5 0 3-1.5 4.5-3.5 4.5S14 18.5 14 16V9.5" />
    </>
  ),
  // Otak
  saraf: (
    <>
      <path d="M12 5a3 3 0 0 0-5.9-.8A3 3 0 0 0 3.5 8a3 3 0 0 0 .3 5.6A3.5 3.5 0 0 0 8.5 19a3 3 0 0 0 3.5 1V5z" />
      <path d="M12 5a3 3 0 0 1 5.9-.8A3 3 0 0 1 20.5 8a3 3 0 0 1-.3 5.6 3.5 3.5 0 0 1-4.7 5.4 3 3 0 0 1-3.5 1" />
      <path d="M8 9.5h1.5M14.5 9.5H16M8.5 14H10M14 14h1.5" />
    </>
  ),
  // Kulit (telapak tangan)
  kulit: (
    <>
      <path d="M18 11V6a2 2 0 0 0-4 0v4" />
      <path d="M14 10V4a2 2 0 0 0-4 0v6" />
      <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.3l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15" />
    </>
  ),
  // Tulang
  tulang: (
    <path d="M17 10c.7.7 1.7.7 2.5.3a2.5 2.5 0 1 0-3.3-3.3c-.4-.8-.4-1.8.3-2.5a2.5 2.5 0 1 0-3.5 0c.7.7.7 1.7 0 2.4L7 13.1c-.7.7-1.7.7-2.4 0a2.5 2.5 0 1 0 0 3.5c.7-.7 1.7-.7 2.5-.3a2.5 2.5 0 1 0 3.3 3.3c.4-.8.4-1.8-.3-2.5L17 10z" />
  ),
  // Tas operasi bertanda tambah
  bedah: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M12 10.5v6M9 13.5h6" />
    </>
  ),
  // Kepala dengan hati
  jiwa: (
    <>
      <path d="M15 21v-3h2a2 2 0 0 0 2-2v-2l2-.5-2-3.5A7 7 0 1 0 8 18.5V21" />
      <path d="M12.5 12.5 10.4 10.4a1.4 1.4 0 0 1 2.1-1.9 1.4 1.4 0 0 1 2.1 1.9z" />
    </>
  ),
  // Ginjal
  urologi: (
    <>
      <path d="M9 4C5.5 4 3 7 3 11s2.5 8 6 8c2.5 0 3.5-2 3.5-4 0-1.5-1.5-2-1.5-4s1.5-2.5 1.5-4S11.5 4 9 4z" />
      <path d="M12.5 11h3.5a3 3 0 0 1 3 3v6" />
    </>
  ),
  // Orang berjalan dengan tongkat bantu
  rehab: (
    <>
      <circle cx="11" cy="4" r="2" />
      <path d="M11 7v6l-3 8" />
      <path d="M11 13l3 3v5" />
      <path d="M8 10l3-1 3 2" />
      <path d="M17 11v10" />
    </>
  ),
  // Apel
  gizi: (
    <>
      <path d="M12 7c-1.5-1-5-1.5-6.5 1.5S4.5 16 6 18.5 9.5 21.5 12 20c2.5 1.5 4.5 1 6-1.5s2-7.5.5-10.5S13.5 6 12 7z" />
      <path d="M12 7c0-2 1-3.5 3-4" />
    </>
  ),
  // Cadangan: gedung rumah sakit bertanda tambah
  lainnya: (
    <>
      <path d="M4 21V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14" />
      <path d="M12 8v6M9 11h6" />
      <path d="M10 21v-3h4v3M2 21h20" />
    </>
  ),
}

// Warna latar, garis, dan ikon per jenis poli (kontras ikon terhadap latar ≥ 4,5:1).
const WARNA = {
  umum: 'bg-[#DCFCE7] border-[#15803D] text-[#14532D]',
  dalam: 'bg-[#FEF3C7] border-[#B45309] text-[#78350F]',
  anak: 'bg-[#E0F2FE] border-[#0369A1] text-[#0C4A6E]',
  kandungan: 'bg-[#FCE7F3] border-[#BE185D] text-[#831843]',
  gigi: 'bg-[#CFFAFE] border-[#0E7490] text-[#164E63]',
  mata: 'bg-[#E0E7FF] border-[#4338CA] text-[#312E81]',
  tht: 'bg-[#EDE9FE] border-[#6D28D9] text-[#4C1D95]',
  jantung: 'bg-[#FEE2E2] border-[#B91C1C] text-[#7F1D1D]',
  paru: 'bg-[#CCFBF1] border-[#0F766E] text-[#134E4A]',
  saraf: 'bg-[#F3E8FF] border-[#7E22CE] text-[#581C87]',
  kulit: 'bg-[#FFEDD5] border-[#C2410C] text-[#7C2D12]',
  tulang: 'bg-[#E7E5E4] border-[#57534E] text-[#292524]',
  bedah: 'bg-[#DBEAFE] border-[#1D4ED8] text-[#1E3A8A]',
  jiwa: 'bg-[#FAE8FF] border-[#A21CAF] text-[#701A75]',
  urologi: 'bg-[#FEF9C3] border-[#A16207] text-[#713F12]',
  rehab: 'bg-[#ECFCCB] border-[#4D7C0F] text-[#365314]',
  gizi: 'bg-[#D1FAE5] border-[#047857] text-[#064E3B]',
  lainnya: 'bg-[#E2E8F0] border-[#475569] text-[#1E293B]',
}

// `ikon` = pilihan Admin (Manajemen Poli); kosong = ditentukan dari nama poli.
export default function IkonPoli({ namaPoli, ikon = null, aktif = true, className = '' }) {
  const jenis = ikon && GAMBAR[ikon] ? ikon : jenisIkonPoli(namaPoli)
  return (
    <div
      data-ikon-poli={jenis}
      className={`flex shrink-0 items-center justify-center rounded-xl border ${WARNA[jenis]} ${
        aktif ? '' : 'opacity-60 grayscale'
      } ${className}`}
    >
      <svg
        className="h-[58%] w-[58%]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {GAMBAR[jenis]}
      </svg>
    </div>
  )
}
