'use client'

import IsianForm, { kelasIsian } from '@/components/dashboard/admin/IsianForm'
import ModalForm from '@/components/dashboard/admin/ModalForm'

// Tambah/ubah akun petugas loket (FR-07). Username tidak bisa diubah; password diisi bila ingin diganti.
export default function FormAkun({ isian, galat, galatUmum, baru, menyimpan, onUbah, onSimpan, onTutup }) {
  return (
    <ModalForm
      judul={baru ? 'Tambah Petugas Loket' : `Ubah ${isian.namalengkap || isian.login}`}
      keterangan={baru ? 'Petugas login dengan username atau NIP dan password ini.' : 'Mengganti password atau menonaktifkan akun langsung mengakhiri sesi petugas itu.'}
      galat={galatUmum}
      menyimpan={menyimpan}
      labelSimpan={baru ? 'Tambah Petugas' : 'Simpan Perubahan'}
      onSimpan={onSimpan}
      onTutup={onTutup}
    >
      <IsianForm id="akun-nama" label="Nama Lengkap & Gelar" wajib galat={galat.namalengkap}>
        <input id="akun-nama" value={isian.namalengkap} onChange={(e) => onUbah('namalengkap', e.target.value)} placeholder="Siti Rahmawati, A.Md.RMIK" className={kelasIsian(galat.namalengkap)} />
      </IsianForm>
      <div className="grid grid-cols-2 gap-3">
        <IsianForm id="akun-login" label="Username" wajib={baru} galat={galat.login} keterangan={baru ? 'Tanpa spasi, contoh: siti.loket1' : 'Username tidak bisa diubah'}>
          <input id="akun-login" value={isian.login} onChange={(e) => onUbah('login', e.target.value.trim())} disabled={!baru} autoComplete="off" className={kelasIsian(galat.login)} />
        </IsianForm>
        <IsianForm id="akun-nip" label="NIP" galat={galat.nip} keterangan="Boleh kosong">
          <input id="akun-nip" value={isian.nip} onChange={(e) => onUbah('nip', e.target.value)} inputMode="numeric" className={kelasIsian(galat.nip)} />
        </IsianForm>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <IsianForm id="akun-loket" label="Nomor Loket" galat={galat.loket} keterangan="Kosong = belum ditugaskan">
          <input id="akun-loket" inputMode="numeric" value={isian.loket} onChange={(e) => onUbah('loket', e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="1" className={kelasIsian(galat.loket)} />
        </IsianForm>
        <IsianForm id="akun-password" label={baru ? 'Password' : 'Password Baru'} wajib={baru} galat={galat.password} keterangan={baru ? 'Minimal 8 karakter' : 'Kosongkan bila tidak diganti'}>
          <input id="akun-password" type="password" value={isian.password} onChange={(e) => onUbah('password', e.target.value)} autoComplete="new-password" className={kelasIsian(galat.password)} />
        </IsianForm>
      </div>
      <label className="flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5">
        <input type="checkbox" checked={isian.aktif} onChange={(e) => onUbah('aktif', e.target.checked)} className="h-4 w-4 accent-[#0D631B]" />
        <span className="text-sm font-bold text-slate-700">Akun aktif</span>
        <span className="text-xs text-slate-500">(nonaktif = tidak bisa login)</span>
      </label>
    </ModalForm>
  )
}
