'use client'

import IsianForm, { kelasIsian } from '@/components/dashboard/admin/IsianForm'
import ModalForm from '@/components/dashboard/admin/ModalForm'

// Tambah/ubah dokter (Keputusan 10): nama, spesialisasi, poli, aktif/nonaktif. Kode dokter dibuat otomatis.
export default function FormDokter({ isian, galat, galatUmum, baru, polies, menyimpan, onUbah, onSimpan, onTutup }) {
  return (
    <ModalForm
      judul={baru ? 'Tambah Dokter' : `Ubah ${isian.namadokter || 'Dokter'}`}
      keterangan={baru ? 'Kode dokter dibuat otomatis. Tambahkan jadwal praktik setelah dokter tersimpan.' : 'Dokter nonaktif tidak tampil di Kiosk dan Pendaftaran.'}
      galat={galatUmum}
      menyimpan={menyimpan}
      labelSimpan={baru ? 'Tambah Dokter' : 'Simpan Perubahan'}
      onSimpan={onSimpan}
      onTutup={onTutup}
    >
      <IsianForm id="dokter-nama" label="Nama Dokter & Gelar" wajib galat={galat.namadokter}>
        <input id="dokter-nama" value={isian.namadokter} onChange={(e) => onUbah('namadokter', e.target.value)} placeholder="dr. Farhan, Sp.PD" className={kelasIsian(galat.namadokter)} />
      </IsianForm>
      <IsianForm id="dokter-spesialisasi" label="Spesialisasi" galat={galat.spesialisasi}>
        <input id="dokter-spesialisasi" value={isian.spesialisasi} onChange={(e) => onUbah('spesialisasi', e.target.value)} placeholder="Spesialis Penyakit Dalam" className={kelasIsian(galat.spesialisasi)} />
      </IsianForm>
      <IsianForm id="dokter-poli" label="Poliklinik" wajib galat={galat.kode_poli}>
        <select id="dokter-poli" value={isian.kode_poli} onChange={(e) => onUbah('kode_poli', e.target.value)} className={kelasIsian(galat.kode_poli)}>
          <option value="">Pilih poliklinik</option>
          {polies.map((p) => (
            <option key={p.kode_poli} value={p.kode_poli}>
              {p.poli}
            </option>
          ))}
        </select>
      </IsianForm>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5">
        <input type="checkbox" checked={isian.aktif} onChange={(e) => onUbah('aktif', e.target.checked)} className="h-4 w-4 accent-[#0D631B]" />
        <span className="text-sm font-bold text-slate-700">Dokter aktif</span>
        <span className="text-xs text-slate-500">(nonaktif = tidak praktik sampai diaktifkan lagi)</span>
      </label>
    </ModalForm>
  )
}
