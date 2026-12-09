// Identitas rumah sakit yang dicetak di tiket dan struk.
// Nama dan alamat resmi dikonfirmasi ke klien; ubah lewat .env.local tanpa mengubah kode.
export const IDENTITAS_RS = Object.freeze({
  nama: process.env.NEXT_PUBLIC_RS_NAMA || 'RS Ummu Hani',
  alamat: process.env.NEXT_PUBLIC_RS_ALAMAT || 'Jl. Mayjend Sungkono No. 46, Purbalingga',
})
