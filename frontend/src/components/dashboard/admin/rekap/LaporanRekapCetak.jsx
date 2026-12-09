'use client'

import { IDENTITAS_RS } from '@/lib/identitas-rs'
import { durasiRingkas, jamWibDetik, tanggalPendek, tulisanPetugas, tulisanStatus } from '@/lib/rekap-admin'
import { createPortal } from 'react-dom'

// Lembar Laporan Rekap Antrian (Admin) A4 mendatar, hitam putih. Dipasang di <body> dan hanya tampil saat dicetak
// (lihat .lembar-cetak di globals.css). Untuk PDF: pilih "Simpan sebagai PDF" di jendela cetak.
export default function LaporanRekapCetak({ laporan }) {
  if (!laporan || typeof document === 'undefined') return null
  const { ringkasan, baris } = laporan
  const satuHari = laporan.periode && !laporan.periode.includes('s.d.')
  return createPortal(
    <div data-testid="laporan-rekap" className="lembar-cetak cetak-laporan-a4 hidden bg-white font-sans text-[8.5pt] text-black print:block">
      <div className="flex items-end justify-between border-b-2 border-black pb-[2mm]">
        <div>
          <p className="text-[14pt] font-black uppercase">{IDENTITAS_RS.nama}</p>
          <p className="text-[8.5pt]">{IDENTITAS_RS.alamat}</p>
        </div>
        <div className="text-right text-[8.5pt]">
          <p>
            Dicetak oleh <strong>{laporan.oleh}</strong>
          </p>
          <p>{laporan.waktuCetak}</p>
        </div>
      </div>
      <h1 className="mt-[3mm] text-[13pt] font-black uppercase">Laporan Rekap Antrian Pasien</h1>
      <p className="text-[9pt]">
        Periode: <strong>{laporan.periode}</strong> · Poliklinik: <strong>{laporan.poli}</strong> · Status: <strong>{laporan.status}</strong>
      </p>
      <table className="mt-[2mm] w-full border-collapse text-center text-[9pt]">
        <tbody>
          <tr>
            {[
              ['Total tiket', ringkasan.total],
              ['Selesai', ringkasan.selesai],
              ['Dilewati', ringkasan.dilewati],
              ['Batal', ringkasan.batal],
              ['Menunggu / dilayani', ringkasan.menunggu + ringkasan.dipanggil],
              ['Rata-rata tunggu', durasiRingkas(ringkasan.rata_rata_tunggu_detik)],
              ['Rata-rata layanan loket', durasiRingkas(ringkasan.rata_rata_pelayanan_detik)],
            ].map(([label, nilai]) => (
              <td key={label} className="border border-black px-[1.5mm] py-[1mm]">
                <span className="block text-[7.5pt]">{label}</span>
                <strong className="text-[11pt]">{nilai}</strong>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <table className="mt-[3mm] w-full border-collapse text-left text-[8pt]">
        <thead>
          <tr>
            {['No', ...(satuHari ? [] : ['Tanggal']), 'No. Antrian', 'Poliklinik', 'Pasien / No. RM', 'Status Akhir', 'Cetak Tiket', 'Panggil Loket', 'Waktu Tunggu', 'Durasi Layanan', 'Petugas Loket'].map((k) => (
              <th key={k} className="border border-black bg-gray-100 px-[1.2mm] py-[0.8mm]">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {baris.length === 0 ? (
            <tr>
              <td colSpan={11} className="border border-black px-[1.2mm] py-[2mm] text-center">
                Tidak ada data antrian pada periode ini.
              </td>
            </tr>
          ) : (
            baris.map((r, i) => (
              <tr key={`${r.tanggalberobat}-${r.tiketreg}`} className="break-inside-avoid">
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{i + 1}</td>
                {!satuHari && <td className="border border-black px-[1.2mm] py-[0.6mm]">{tanggalPendek(r.tanggalberobat)}</td>}
                <td className="border border-black px-[1.2mm] py-[0.6mm] font-bold">{r.tiketreg}</td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{r.nama_poli || r.poli}</td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">
                  {r.nama_pasien || 'Belum didaftarkan'}
                  {r.norm ? ` / ${r.norm}` : ''}
                </td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{tulisanStatus(r)}</td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{jamWibDetik(r.task1).replace(' WIB', '')}</td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{jamWibDetik(r.task2 || r.waktu_dipanggil).replace(' WIB', '')}</td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{durasiRingkas(r.durasi_tunggu_detik)}</td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{r.status_pendaftaran === 'done' ? durasiRingkas(r.durasi_pelayanan_detik) : '–'}</td>
                <td className="border border-black px-[1.2mm] py-[0.6mm]">{tulisanPetugas(r)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <p className="mt-[2mm] text-[7.5pt]">
        Waktu tunggu = tiket diambil sampai dipanggil ke loket. Durasi layanan = dipanggil sampai selesai di loket (pasien Selesai).
      </p>
    </div>,
    document.body
  )
}
