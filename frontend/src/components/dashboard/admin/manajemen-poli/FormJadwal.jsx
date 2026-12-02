'use client'

import IsianForm, { kelasIsian } from '@/components/dashboard/admin/IsianForm'
import ModalForm from '@/components/dashboard/admin/ModalForm'
import { NAMA_HARI } from '@/lib/jadwal-dokter'

// Tambah/ubah jadwal praktik dokter: hari, jam mulai–selesai (WIB), kuota pasien (kosong = tanpa batas).
export default function FormJadwal({ isian, galat, galatUmum, baru, namaDokter, menyimpan, onUbah, onSimpan, onTutup }) {
  return (
    <ModalForm
      judul={baru ? 'Tambah Jadwal Praktik' : 'Ubah Jadwal Praktik'}
      keterangan={`${namaDokter}. Kuota jadwal dipakai Kiosk untuk menghitung sisa tiket poli hari itu.`}
      galat={galatUmum}
      menyimpan={menyimpan}
      labelSimpan={baru ? 'Tambah Jadwal' : 'Simpan Jadwal'}
      onSimpan={onSimpan}
      onTutup={onTutup}
      lebar="max-w-md"
    >
      <IsianForm id="jadwal-hari" label="Hari" wajib galat={galat.hari}>
        <select id="jadwal-hari" value={isian.hari} onChange={(e) => onUbah('hari', e.target.value)} className={kelasIsian(galat.hari)}>
          {NAMA_HARI.slice(1).map((nama, i) => (
            <option key={nama} value={String(i + 1)}>
              {nama}
            </option>
          ))}
        </select>
      </IsianForm>
      <div className="grid grid-cols-2 gap-3">
        <IsianForm id="jadwal-mulai" label="Jam Mulai (WIB)" wajib galat={galat.jam_mulai}>
          <input id="jadwal-mulai" type="time" value={isian.jam_mulai} onChange={(e) => onUbah('jam_mulai', e.target.value)} className={kelasIsian(galat.jam_mulai)} />
        </IsianForm>
        <IsianForm id="jadwal-selesai" label="Jam Selesai (WIB)" wajib galat={galat.jam_selesai}>
          <input id="jadwal-selesai" type="time" value={isian.jam_selesai} onChange={(e) => onUbah('jam_selesai', e.target.value)} className={kelasIsian(galat.jam_selesai)} />
        </IsianForm>
      </div>
      <IsianForm id="jadwal-kuota" label="Kuota Pasien" galat={galat.kuota} keterangan="Kosong = tanpa batas">
        <input id="jadwal-kuota" inputMode="numeric" value={isian.kuota} onChange={(e) => onUbah('kuota', e.target.value.replace(/\D/g, '').slice(0, 3))} className={kelasIsian(galat.kuota)} />
      </IsianForm>
    </ModalForm>
  )
}
