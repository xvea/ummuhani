'use client'

import { IDENTITAS_RS } from '@/lib/identitas-rs'
import { createPortal } from 'react-dom'

const KOLOM = ['No', 'No. Antrian', 'Jenis', 'Poliklinik', 'Nama Pasien', 'Status', 'Ambil Tiket', 'Dipanggil', 'Selesai', 'Lama Layanan']

// Lembar Rekap Antrian ukuran A4 tegak. Dipasang di <body> dan hanya tampil saat dicetak; tampilan dashboard
// disembunyikan ketika lembar ini ada (lihat globals.css .lembar-cetak). Hitam putih agar jelas di printer biasa.
export default function RekapAntrianCetak({ rekap }) {
  if (!rekap || typeof document === 'undefined') return null
  const { ringkasan } = rekap

  return createPortal(
    <div data-testid="rekap-antrian" className="lembar-cetak cetak-rekap-a4 hidden bg-white font-sans text-[9pt] text-black print:block">
      <div className="flex items-end justify-between border-b-2 border-black pb-[2mm]">
        <div>
          <p className="text-[14pt] font-black uppercase">{IDENTITAS_RS.nama}</p>
          <p className="text-[8.5pt]">{IDENTITAS_RS.alamat}</p>
        </div>
        <div className="text-right text-[8.5pt]">
          <p>
            {rekap.loket} · Petugas: <strong>{rekap.petugas}</strong>
          </p>
          <p>Dicetak {rekap.waktuCetak}</p>
        </div>
      </div>

      <h1 className="mt-[3mm] text-[13pt] font-black uppercase">{rekap.judul}</h1>

      <table className="mt-[2mm] w-full border-collapse text-center text-[9pt]">
        <tbody>
          <tr>
            {[
              ['Total', ringkasan.total],
              ['Menunggu', ringkasan.menunggu],
              ['Sedang dilayani', ringkasan.dilayani],
              ['Selesai', ringkasan.selesai],
              ['Dilewati', ringkasan.dilewati],
              ['Batal', ringkasan.batal ?? 0],
              ['Rata lama layanan', ringkasan.rataPelayanan],
            ].map(([label, nilai]) => (
              <td key={label} className="border border-black px-[1.5mm] py-[1mm]">
                <span className="block text-[7.5pt] uppercase">{label}</span>
                <strong className="text-[12pt]">{nilai}</strong>
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      <table className="mt-[3mm] w-full border-collapse text-left">
        <thead>
          <tr>
            {KOLOM.map((k) => (
              <th key={k} className="border border-black bg-neutral-200 px-[1.5mm] py-[1mm] text-[8pt] font-bold">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rekap.baris.length === 0 ? (
            <tr>
              <td colSpan={KOLOM.length} className="border border-black px-[1.5mm] py-[2mm] text-center">
                Tidak ada data antrian hari ini.
              </td>
            </tr>
          ) : (
            rekap.baris.map((b) => (
              <tr key={b.nomor} className="break-inside-avoid">
                <td className="border border-black px-[1.5mm] py-[0.8mm] text-center">{b.no}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm] font-bold">{b.nomor}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm]">{b.jenis}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm]">{b.poli}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm]">{b.pasien}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm]">{b.status}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm] text-center">{b.jamTiket}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm] text-center">{b.jamDipanggil}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm] text-center">{b.jamSelesai}</td>
                <td className="border border-black px-[1.5mm] py-[0.8mm] text-center">{b.lama}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <p className="mt-[2mm] text-[7.5pt]">
        Lama layanan dihitung dari antrian dipanggil ke loket sampai ditekan Selesai. Semua jam dalam WIB.
      </p>
    </div>,
    document.body
  )
}
