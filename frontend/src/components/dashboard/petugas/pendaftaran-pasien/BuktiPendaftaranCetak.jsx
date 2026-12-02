'use client'

import { IDENTITAS_RS } from '@/lib/identitas-rs'
import { createPortal } from 'react-dom'

function Baris({ label, children }) {
  return (
    <div className="flex gap-[2mm] py-[0.4mm] text-[9pt] leading-snug">
      <span className="w-[24mm] shrink-0">{label}</span>
      <span className="font-bold break-words">: {children}</span>
    </div>
  )
}

// Bukti Pendaftaran Rawat Jalan untuk printer thermal 80 mm. Dipasang langsung di <body> dan hanya tampil saat
// dicetak; seluruh tampilan dashboard disembunyikan ketika lembar ini ada (lihat globals.css .lembar-cetak).
// Tulisan hitam polos tanpa latar agar jelas di kertas thermal dan tidak terpengaruh tema Gelap.
export default function BuktiPendaftaranCetak({ bukti }) {
  if (!bukti || typeof document === 'undefined') return null

  return createPortal(
    <div
      data-testid="bukti-pendaftaran"
      className="lembar-cetak cetak-bukti-80 hidden w-[80mm] bg-white px-[4mm] py-[3mm] font-sans text-black print:block"
    >
      <div className="text-center">
        <p className="text-[13pt] font-black uppercase">{IDENTITAS_RS.nama}</p>
        <p className="text-[8pt] leading-tight">{IDENTITAS_RS.alamat}</p>
        <p className="mt-[2mm] border-y border-dashed border-black py-[1mm] text-[10pt] font-black uppercase">
          Bukti Pendaftaran Rawat Jalan
        </p>
        <p className="mt-[1.5mm] text-[8pt] font-bold uppercase">Nomor antrian</p>
        <p className="text-[26pt] leading-none font-black">{bukti.nomorAntrian}</p>
      </div>

      <div className="mt-[2mm] border-b border-dashed border-black pb-[1.5mm]">
        <Baris label="No. RM">{bukti.norm}</Baris>
        <Baris label="Nama">{bukti.nama}</Baris>
        <Baris label="NIK">{bukti.nik}</Baris>
        <Baris label="Tgl. Lahir">
          {bukti.tanggalLahir}
          {bukti.usia !== '-' ? ` (${bukti.usia})` : ''}
        </Baris>
        <Baris label="Penjamin">{bukti.penjamin}</Baris>
        {bukti.noBpjs && <Baris label="No. BPJS">{bukti.noBpjs}</Baris>}
      </div>

      <div className="mt-[1.5mm] border-b border-dashed border-black pb-[1.5mm]">
        <Baris label="Poliklinik">{bukti.namaPoli}</Baris>
        {bukti.lokasiPoli && <Baris label="Lokasi">{bukti.lokasiPoli}</Baris>}
        <Baris label="Dokter">{bukti.dokter}</Baris>
        <Baris label="Tgl. Berobat">{bukti.tanggalBerobat}</Baris>
      </div>

      <p className="mt-[2mm] text-center text-[10pt] font-black">
        Silakan langsung menuju {bukti.namaPoli}
        {bukti.lokasiPoli ? ` (${bukti.lokasiPoli})` : ''}.
      </p>
      <p className="mt-[0.5mm] text-center text-[8pt] leading-tight">
        Tunjukkan bukti ini kepada petugas poli dan simpan sampai pemeriksaan selesai.
      </p>

      <div className="mt-[2mm] border-t border-dashed border-black pt-[1mm] text-center text-[7.5pt] leading-tight">
        <p>
          {bukti.loket} · Petugas: {bukti.petugas}
        </p>
        <p>Dicetak {bukti.waktuCetak}</p>
        {bukti.kodebooking && <p>{bukti.kodebooking}</p>}
      </div>
    </div>,
    document.body
  )
}
