'use client'

function calculateAgeLabel(dob, todayIso) {
  if (!dob || !todayIso) return '-'
  const birth = new Date(dob)
  const now = new Date(todayIso)
  if (Number.isNaN(birth.getTime()) || Number.isNaN(now.getTime())) return '-'
  let years = now.getFullYear() - birth.getFullYear()
  let months = now.getMonth() - birth.getMonth()
  if (now.getDate() < birth.getDate()) months -= 1
  if (months < 0) {
    years -= 1
    months += 12
  }
  if (years < 0) return '-'
  return `${years} Tahun ${months} Bulan`
}

export default function PatientIdentityFormCard({ form, todayIso, onChange, mode = 'lama' }) {
  const pasienBaru = mode === 'baru'
  const ageLabel = calculateAgeLabel(form.tanggalLahir, todayIso)

  return (
    <div data-mode={mode} className="kotak-timbul rounded-3xl p-6">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className={`h-5 w-1.5 rounded-full ${pasienBaru ? 'bg-sky-700' : 'bg-[#0D631B]'}`} />
          <h2 className="text-base font-black text-slate-800">
            {pasienBaru ? 'Formulir Registrasi Pasien Baru' : 'Data Identitas Pasien Lama'}
          </h2>
        </div>
        <span className="text-xs font-extrabold tracking-wider text-slate-600 uppercase">
          IDENTITAS POKOK & KONTAK
        </span>
      </div>

      <div className="space-y-4">
        {/* No. Rekam Medis: Pasien Lama dari hasil cari, Pasien Baru dibuat otomatis (Keputusan 20, Chat 8) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-[1.5px] border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5">
          <span className="text-xs font-bold text-slate-700">No. Rekam Medis</span>
          {pasienBaru ? (
            <span className="rounded-lg bg-sky-100 px-2.5 py-1 text-sm font-extrabold text-sky-800">
              Dibuat otomatis saat disimpan
            </span>
          ) : form.norm ? (
            <span className="rounded-lg bg-emerald-100 px-2.5 py-1 text-sm font-extrabold text-emerald-800 tabular-nums">
              {form.norm}
            </span>
          ) : (
            <span className="text-sm font-semibold text-slate-600">Cari pasien lama terlebih dahulu</span>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Nama Lengkap Pasien <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={form.nama}
            onChange={(e) => onChange('nama', e.target.value)}
            placeholder="Nama lengkap sesuai KTP"
            className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              NIK (16 Digit KTP) <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              maxLength={16}
              value={form.nik}
              onChange={(e) => onChange('nik', e.target.value)}
              placeholder="330301..."
              className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">No. Kartu BPJS / Asuransi</label>
            <input
              type="text"
              value={form.noBpjs}
              onChange={(e) => onChange('noBpjs', e.target.value)}
              placeholder="0001234567891"
              className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">
              Tanggal Lahir <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={form.tanggalLahir}
              onChange={(e) => onChange('tanggalLahir', e.target.value)}
              className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-slate-700">
              <span>Usia Saat Ini</span>
              <span className="text-xs font-semibold text-slate-400">(Kalkulasi Otomatis)</span>
            </label>
            <input
              type="text"
              readOnly
              value={ageLabel}
              className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-slate-700"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Nomor WhatsApp / Telepon Aktif <span className="text-red-500">*</span>
          </label>
          <input
            type="tel"
            value={form.telepon}
            onChange={(e) => onChange('telepon', e.target.value)}
            placeholder="0812-3456-7890"
            className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Alamat Tempat Tinggal Lengkap (Sesuai KTP / Domisili) <span className="text-red-500">*</span>
          </label>
          <textarea
            rows={3}
            value={form.alamat}
            onChange={(e) => onChange('alamat', e.target.value)}
            placeholder="Jl. MT Haryono No. 14, Purbalingga"
            className="w-full rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 shadow-inner outline-none focus:border-emerald-600"
          />
        </div>
      </div>
    </div>
  )
}
