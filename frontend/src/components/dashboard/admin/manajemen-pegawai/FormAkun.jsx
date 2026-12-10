'use client'

import IsianForm, { kelasIsian } from '@/components/dashboard/admin/IsianForm'
import ModalForm from '@/components/dashboard/admin/ModalForm'

const PILIHAN_PERAN = [
  { nilai: 'petugas', label: 'Petugas Loket', keterangan: 'Memanggil & mendaftarkan pasien di loket' },
  { nilai: 'admin', label: 'Administrator', keterangan: 'Mengelola poli, dokter, akun, dan rekap' },
]

// Tambah/ubah akun Petugas Loket atau Administrator (FR-07). Peran dan username tidak bisa diubah setelah dibuat;
// password diisi bila ingin diganti. Administrator tidak memakai nomor loket.
export default function FormAkun({ isian, galat, galatUmum, baru, sendiri = false, menyimpan, onUbah, onSimpan, onTutup }) {
  const admin = isian.grupuser === 'admin'
  const keterangan = baru
    ? 'Akun login dengan username atau NIP dan password ini, sesuai peran yang dipilih.'
    : sendiri
      ? 'Ini akun yang sedang Anda pakai. Mengganti password tidak mengakhiri sesi Anda.'
      : `${admin ? 'Administrator' : 'Petugas Loket'} · mengganti password atau menonaktifkan akun langsung mengakhiri sesinya.`
  return (
    <ModalForm
      judul={baru ? 'Tambah Akun Pegawai' : `Ubah ${isian.namalengkap || isian.login}`}
      keterangan={keterangan}
      galat={galatUmum}
      menyimpan={menyimpan}
      labelSimpan={baru ? (admin ? 'Tambah Administrator' : 'Tambah Petugas') : 'Simpan Perubahan'}
      onSimpan={onSimpan}
      onTutup={onTutup}
    >
      {baru && (
        <fieldset>
          <legend className="mb-1.5 text-xs font-extrabold tracking-wide text-slate-600 uppercase">
            Peran Akun <span className="text-red-600">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Peran akun">
            {PILIHAN_PERAN.map((p) => {
              const dipilih = isian.grupuser === p.nilai
              return (
                <label
                  key={p.nilai}
                  className={`interaksi-rs flex cursor-pointer items-start gap-2.5 rounded-xl border-[1.5px] px-3.5 py-2.5 ${
                    dipilih ? (p.nilai === 'admin' ? 'border-sky-600 bg-sky-50' : 'border-[#0D631B] bg-emerald-50') : 'border-slate-300 bg-white'
                  }`}
                >
                  <input type="radio" name="akun-peran" value={p.nilai} checked={dipilih} onChange={() => onUbah('grupuser', p.nilai)} className="mt-0.5 h-4 w-4 accent-[#0D631B]" />
                  <span>
                    <span className="block text-sm font-extrabold text-slate-800">{p.label}</span>
                    <span className="block text-xs text-slate-600">{p.keterangan}</span>
                  </span>
                </label>
              )
            })}
          </div>
          {galat.grupuser && <p className="mt-1 text-xs font-bold text-red-700">{galat.grupuser}</p>}
        </fieldset>
      )}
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
        {admin ? (
          <div className="flex items-center rounded-xl border-[1.5px] border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-900">
            Administrator membuka Panel Admin dan tidak memakai nomor loket.
          </div>
        ) : (
          <IsianForm id="akun-loket" label="Nomor Loket" galat={galat.loket} keterangan="Kosong = belum ditugaskan">
            <input id="akun-loket" inputMode="numeric" value={isian.loket} onChange={(e) => onUbah('loket', e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="1" className={kelasIsian(galat.loket)} />
          </IsianForm>
        )}
        <IsianForm id="akun-password" label={baru ? 'Password' : 'Password Baru'} wajib={baru} galat={galat.password} keterangan={baru ? 'Minimal 8 karakter' : 'Kosongkan bila tidak diganti'}>
          <input id="akun-password" type="password" value={isian.password} onChange={(e) => onUbah('password', e.target.value)} autoComplete="new-password" className={kelasIsian(galat.password)} />
        </IsianForm>
      </div>
      {!sendiri && (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5">
          <input type="checkbox" checked={isian.aktif} onChange={(e) => onUbah('aktif', e.target.checked)} className="h-4 w-4 accent-[#0D631B]" />
          <span className="text-sm font-bold text-slate-700">Akun aktif</span>
          <span className="text-xs text-slate-500">(nonaktif = tidak bisa login)</span>
        </label>
      )}
    </ModalForm>
  )
}
