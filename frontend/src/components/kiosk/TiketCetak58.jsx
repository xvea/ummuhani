import { IDENTITAS_RS } from '@/lib/identitas-rs'

// Lembar tiket untuk printer thermal 58 mm. Hanya tampil saat dicetak (window.print).
// Tulisan hitam polos tanpa latar agar jelas di kertas thermal.
export default function TiketCetak58({ nomor, jenisPasien, namaPoli, lokasiPoli, sisaAntrian, waktu, kodebooking }) {
  return (
    <div className="cetak-tiket-58 hidden w-[58mm] px-[3mm] py-[2mm] text-center font-sans text-black print:block">
      <p className="text-[12pt] font-black uppercase">{IDENTITAS_RS.nama}</p>
      <p className="text-[7pt] leading-tight">{IDENTITAS_RS.alamat}</p>
      <p className="mt-[2mm] border-y border-dashed border-black py-[1mm] text-[8pt] font-bold uppercase">
        Tiket Antrian Pendaftaran
      </p>
      <p className="mt-[1mm] text-[7pt] uppercase">Nomor antrian</p>
      <p className="text-[30pt] leading-none font-black">{nomor}</p>
      <p className="mt-[1mm] text-[9pt] font-bold uppercase">{jenisPasien}</p>
      <p className="mt-[1mm] text-[9pt] font-bold uppercase">{namaPoli}</p>
      {lokasiPoli && <p className="text-[7pt]">{lokasiPoli}</p>}
      <p className="mt-[2mm] text-[8pt]">Antrian di depan Anda: {sisaAntrian} pasien</p>
      <p className="mt-[2mm] border-y border-dashed border-black py-[1mm] text-[9pt] font-bold">
        Tunggu panggilan ke loket
      </p>
      <p className="mt-[1mm] text-[7pt] leading-tight">
        Nomor dan loket tujuan akan dipanggil melalui pengeras suara dan layar TV ruang tunggu.
      </p>
      {waktu && <p className="mt-[2mm] text-[7pt]">{waktu}</p>}
      {kodebooking && <p className="text-[6pt]">{kodebooking}</p>}
    </div>
  )
}
