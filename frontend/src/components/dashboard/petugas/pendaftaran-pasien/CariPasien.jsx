'use client'

import { formatTanggalIndonesia } from '@/lib/bukti-pendaftaran'

const JENIS_KELAMIN = { L: 'Laki-laki', P: 'Perempuan' }

// Daftar hasil cari Pasien Lama: petugas memilih pasien yang cocok dengan KTP/kartu berobat.
function HasilCari({ hasil, onPilih }) {
  if (!hasil) return null
  if (!hasil.pasien.length) {
    return (
      <div role="status" className="mt-4 rounded-xl border-[1.5px] border-amber-300 bg-amber-50 px-4 py-3 text-sm">
        <p className="font-extrabold text-amber-900">Pasien dengan kata &ldquo;{hasil.kata}&rdquo; tidak ditemukan.</p>
        <p className="mt-0.5 text-xs font-semibold text-amber-800">
          Periksa kembali No. RM, NIK, atau ejaan nama. Bila pasien belum pernah berobat, pilih tab Pasien Baru.
        </p>
      </div>
    )
  }
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-bold text-slate-600">
        {hasil.lebih
          ? `Menampilkan ${hasil.pasien.length} pasien pertama untuk "${hasil.kata}". Perjelas kata pencarian bila pasien belum terlihat.`
          : `${hasil.pasien.length} pasien ditemukan untuk "${hasil.kata}". Pilih yang sesuai dengan KTP pasien.`}
      </p>
      <ul aria-label="Hasil cari pasien lama" className="space-y-2">
        {hasil.pasien.map((p) => (
          <li
            key={p.norm}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-slate-200 bg-white px-4 py-3"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-black text-slate-800">{p.nama}</span>
                <span className="rounded-lg bg-emerald-100 px-2 py-0.5 text-xs font-extrabold text-emerald-800 tabular-nums">
                  No. RM {p.norm}
                </span>
              </p>
              <p className="text-xs font-semibold text-slate-600">
                NIK {p.nik || '-'} · {formatTanggalIndonesia(p.tgllahir)} · {JENIS_KELAMIN[p.jenis_kelamin] || '-'}
              </p>
              <p className="truncate text-xs font-medium text-slate-500">{p.alamat || '-'}</p>
            </div>
            <button
              type="button"
              onClick={() => onPilih(p)}
              aria-label={`Pilih ${p.nama} (No. RM ${p.norm})`}
              className="interaksi-rs rounded-xl border-[1.5px] border-emerald-600 bg-white px-4 py-2 text-sm font-extrabold text-[#0D631B] hover:bg-emerald-50"
            >
              Pilih
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function CariPasien({
  mode,
  onModeChange,
  kataCari,
  onKataCariChange,
  onSearch,
  searching,
  hasilCari,
  onPilih,
  foundPatient,
  onGantiPasien,
  lookupError,
  pemilikNik,
  onBukaPasienLama,
}) {
  return (
    <div className={`kotak-timbul rounded-3xl p-6 ${mode === 'baru' ? 'timbul-biru' : 'timbul-hijau'}`}>
      <h1 className="text-lg font-black text-slate-800">Pendaftaran Pasien & Validasi Berkas</h1>
      <p className="mt-0.5 text-sm font-medium text-slate-600">
        Pilih status kunjungan pasien, lalu cari data pasien lama atau isi data pasien baru
      </p>

      {/* Tab status kunjungan: Pasien Lama (hijau, cari) dan Pasien Baru (biru, registrasi) */}
      <div role="tablist" aria-label="Status kunjungan pasien" className="mt-4 grid max-w-2xl grid-cols-2 gap-3">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'lama'}
          onClick={() => onModeChange('lama')}
          className={`interaksi-rs flex items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3 text-left ${
            mode === 'lama'
              ? 'border-[#0D631B] bg-[#0D631B] text-white shadow-[0_3px_0_rgba(6,61,16,0.45)]'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-emerald-50'
          }`}
        >
          <svg className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" strokeWidth="2.2" />
            <path strokeLinecap="round" strokeWidth="2.2" d="M20 20l-3.5-3.5" />
          </svg>
          <span>
            <span className="block text-sm font-extrabold">Pasien Lama</span>
            <span className="block text-xs font-semibold opacity-85">Sudah punya No. Rekam Medis</span>
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'baru'}
          onClick={() => onModeChange('baru')}
          className={`interaksi-rs flex items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3 text-left ${
            mode === 'baru'
              ? 'border-[#005A8A] bg-[#005A8A] text-white shadow-[0_3px_0_rgba(0,58,92,0.45)]'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-sky-50'
          }`}
        >
          <svg className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10" cy="8" r="4" strokeWidth="2.2" />
            <path strokeLinecap="round" strokeWidth="2.2" d="M3 20a7 7 0 0114 0M19 8v6M16 11h6" />
          </svg>
          <span>
            <span className="block text-sm font-extrabold">Pasien Baru</span>
            <span className="block text-xs font-semibold opacity-85">Belum pernah berobat, isi registrasi</span>
          </span>
        </button>
      </div>

      {/* Pasien Lama: kotak cari */}
      {mode === 'lama' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSearch()
          }}
          className="mt-4 flex flex-wrap items-center gap-3"
        >
          <label className="sr-only" htmlFor="cari-pasien-lama">
            Cari pasien lama
          </label>
          <input
            id="cari-pasien-lama"
            type="search"
            maxLength={100}
            value={kataCari}
            onChange={(e) => onKataCariChange(e.target.value)}
            placeholder="Cari No. RM, NIK, No. BPJS, atau nama pasien (contoh: 000001)..."
            className="min-w-[240px] flex-1 rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={searching || !kataCari.trim()}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {searching ? 'Mencari...' : 'Cari Pasien'}
          </button>
        </form>
      )}

      {mode === 'lama' && !foundPatient && <HasilCari hasil={hasilCari} onPilih={onPilih} />}

      {/* Pasien Baru: penjelasan registrasi */}
      {mode === 'baru' && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border-[1.5px] border-sky-300 bg-white px-4 py-3 text-sm text-slate-700">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-black text-sky-800">
            i
          </span>
          <p>
            Isi <strong className="font-extrabold text-slate-800">Formulir Registrasi Pasien Baru</strong> di bawah sesuai
            KTP. <strong className="font-extrabold text-slate-800">No. Rekam Medis dibuat otomatis</strong> oleh sistem saat
            data disimpan.
          </p>
        </div>
      )}

      {/* Pasien Baru dengan NIK yang sudah terdaftar: diarahkan ke Pasien Lama (Keputusan 20) */}
      {mode === 'baru' && pemilikNik && (
        <div
          role="alert"
          data-testid="nik-terdaftar"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-amber-300 bg-amber-50 px-4 py-3"
        >
          <p className="text-sm font-semibold text-amber-900">
            {pemilikNik.field === 'no_bpjs' ? 'No. Kartu BPJS' : 'NIK'} ini sudah terdaftar atas{' '}
            <strong className="font-black">{pemilikNik.nama || 'pasien lain'}</strong> (No. RM{' '}
            <strong className="font-black tabular-nums">{pemilikNik.norm}</strong>). Pasien ini adalah pasien lama.
          </p>
          <button
            type="button"
            onClick={() => onBukaPasienLama(pemilikNik.norm)}
            className="interaksi-rs rounded-xl bg-[#0D631B] px-4 py-2 text-sm font-extrabold text-white shadow-[0_3px_0_rgba(6,61,16,0.45)] hover:bg-[#094a14]"
          >
            Buka di Pasien Lama
          </button>
        </div>
      )}

      {/* Found Banner */}
      {foundPatient && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-emerald-300 bg-white px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-[#0D631B]">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
              </svg>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black tracking-wider text-[#0D631B] uppercase">
                  PASIEN DITEMUKAN •
                </span>
                <span className="text-sm font-black text-slate-800">{foundPatient.nama}</span>
                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-extrabold text-[#166534]">
                  Terpilih
                </span>
              </div>
              <p className="mt-0.5 text-xs font-semibold text-slate-600">
                NO. RM: <strong className="text-slate-800">{foundPatient.norm}</strong>
              </p>
            </div>
          </div>
          {onGantiPasien && (
            <button
              type="button"
              onClick={onGantiPasien}
              className="interaksi-rs rounded-xl border-[1.5px] border-slate-300 bg-white px-4 py-2 text-sm font-extrabold text-slate-700 hover:bg-slate-100"
            >
              Ganti Pasien
            </button>
          )}
        </div>
      )}

      {/* Not Found / Error Feedback */}
      {lookupError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
        >
          {lookupError}
        </div>
      )}
    </div>
  )
}
