'use client'

import IkonPoli from '@/components/kiosk/IkonPoli'
import IsianForm, { kelasIsian } from '@/components/dashboard/admin/IsianForm'
import ModalForm from '@/components/dashboard/admin/ModalForm'
import { PILIHAN_IKON_POLI } from '@/lib/kiosk'

// Tambah/ubah poliklinik. Kode poli hanya diisi saat tambah (dipakai di nomor tiket & data lama).
export default function FormPoli({ isian, galat, galatUmum, baru, menyimpan, onUbah, onSimpan, onTutup }) {
  const isi = (nama) => (e) => onUbah(nama, e.target.value)
  return (
    <ModalForm
      judul={baru ? 'Tambah Poliklinik' : `Ubah ${isian.poli || 'Poliklinik'}`}
      keterangan={baru ? 'Poli baru berstatus Tutup sampai dibuka; tampil di Kiosk, Display, dan Pendaftaran.' : 'Perubahan langsung tampil di Kiosk, Display, dan Pendaftaran.'}
      galat={galatUmum}
      menyimpan={menyimpan}
      labelSimpan={baru ? 'Tambah Poliklinik' : 'Simpan Perubahan'}
      onSimpan={onSimpan}
      onTutup={onTutup}
    >
      <div className="grid grid-cols-2 gap-3">
        <IsianForm id="poli-kode" label="Kode Poli" wajib={baru} galat={galat.kode_poli} keterangan={baru ? 'Contoh: GIGI' : 'Kode tidak bisa diubah'}>
          <input id="poli-kode" value={isian.kode_poli} onChange={isi('kode_poli')} disabled={!baru} className={kelasIsian(galat.kode_poli)} />
        </IsianForm>
        <IsianForm id="poli-huruf" label="Huruf Antrian" galat={galat.huruf_antrian} keterangan="Kosong = dipilih otomatis">
          <input id="poli-huruf" value={isian.huruf_antrian} onChange={isi('huruf_antrian')} placeholder="Contoh: G" className={kelasIsian(galat.huruf_antrian)} />
        </IsianForm>
      </div>
      <IsianForm id="poli-nama" label="Nama Poliklinik" wajib galat={galat.poli}>
        <input id="poli-nama" value={isian.poli} onChange={isi('poli')} placeholder="Contoh: Poli Gigi & Mulut" className={kelasIsian(galat.poli)} />
      </IsianForm>
      <IsianForm id="poli-deskripsi" label="Deskripsi Singkat (tampil di Kiosk)" galat={galat.deskripsi}>
        <input id="poli-deskripsi" value={isian.deskripsi} onChange={isi('deskripsi')} className={kelasIsian(galat.deskripsi)} />
      </IsianForm>
      <div className="grid grid-cols-2 gap-3">
        <IsianForm id="poli-lokasi" label="Lokasi" galat={galat.lokasi}>
          <input id="poli-lokasi" value={isian.lokasi} onChange={isi('lokasi')} placeholder="Lantai 1, Ruang 101" className={kelasIsian(galat.lokasi)} />
        </IsianForm>
        <IsianForm id="poli-kuota" label="Kuota Tiket per Hari" galat={galat.kuota} keterangan="Kosong = tanpa batas">
          <input id="poli-kuota" inputMode="numeric" value={isian.kuota} onChange={(e) => onUbah('kuota', e.target.value.replace(/\D/g, '').slice(0, 4))} className={kelasIsian(galat.kuota)} />
        </IsianForm>
      </div>
      <IsianForm id="poli-ikon" label="Ikon di Kiosk" galat={galat.ikon} keterangan="Otomatis = dipilih dari nama poli">
        <div className="flex items-center gap-3">
          <IkonPoli namaPoli={isian.poli} ikon={isian.ikon || null} className="h-11 w-11" />
          <select id="poli-ikon" value={isian.ikon} onChange={isi('ikon')} className={kelasIsian(galat.ikon)}>
            <option value="">Otomatis dari nama poli</option>
            {PILIHAN_IKON_POLI.map(([nilai, label]) => (
              <option key={nilai} value={nilai}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </IsianForm>
    </ModalForm>
  )
}
