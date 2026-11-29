'use client'

export default function ClinicDoctorFormCard({ form, polies, onChange }) {
  return (
    <div className="rounded-3xl border border-white bg-white/95 p-6 shadow-sm">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="h-5 w-1.5 rounded-full bg-sky-700" />
          <h2 className="text-base font-black text-slate-800">Tujuan Klinik & Dokter</h2>
        </div>
        <span className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">UNIT & PEMBAYARAN</span>
      </div>

      <div className="space-y-4">
        {/* Jenis Penjamin */}
        <div>
          <label className="mb-2 block text-xs font-bold text-slate-700">
            Jenis Penjamin / Cara Bayar <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3.5 transition ${
                form.jenisPenjamin === 'BPJS'
                  ? 'border-emerald-600 bg-emerald-50/70'
                  : 'border-slate-200 bg-slate-50 hover:bg-white'
              }`}
            >
              <input
                type="radio"
                name="jenisPenjamin"
                value="BPJS"
                checked={form.jenisPenjamin === 'BPJS'}
                onChange={() => onChange('jenisPenjamin', 'BPJS')}
                className="mt-1 accent-[#0D631B]"
              />
              <div>
                <span className="block text-xs font-black text-slate-800">BPJS Kesehatan</span>
                <span className="block text-[10px] font-medium text-slate-500">Hak Kelas • Rujukan Faskes 1</span>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3.5 transition ${
                form.jenisPenjamin === 'Umum'
                  ? 'border-sky-600 bg-sky-50/70'
                  : 'border-slate-200 bg-slate-50 hover:bg-white'
              }`}
            >
              <input
                type="radio"
                name="jenisPenjamin"
                value="Umum"
                checked={form.jenisPenjamin === 'Umum'}
                onChange={() => onChange('jenisPenjamin', 'Umum')}
                className="mt-1 accent-sky-700"
              />
              <div>
                <span className="block text-xs font-black text-slate-800">Pasien Umum</span>
                <span className="block text-[10px] font-medium text-slate-500">Mandiri / Tunai / QRIS</span>
              </div>
            </label>
          </div>
        </div>

        {/* Poliklinik Tujuan */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Poliklinik Tujuan <span className="text-red-500">*</span>
          </label>
          <select
            value={form.poli}
            onChange={(e) => onChange('poli', e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-600 focus:bg-white"
          >
            <option value="">-- Pilih Poliklinik --</option>
            {polies.map((p) => (
              <option key={p.kode_poli} value={p.kode_poli}>
                {p.poli} {p.aktifonline ? '(Buka)' : '(Tutup)'}
              </option>
            ))}
          </select>
        </div>

        {/* Dokter Pemeriksa */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">Dokter Pemeriksa & Sesi Praktek</label>
          <select
            value={form.dokter}
            onChange={(e) => onChange('dokter', e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-600 focus:bg-white"
          >
            <option value="">Dokter Jaga Poliklinik (Otomatis)</option>
            <option value="dr. Farhan, Sp.PD — Praktek: 08:00">dr. Farhan, Sp.PD — Praktek: 08:00</option>
            <option value="dr. Hendra, Sp.A — Praktek: 08:30">dr. Hendra, Sp.A — Praktek: 08:30</option>
            <option value="drg. Anindya K. — Praktek: 09:00">drg. Anindya K. — Praktek: 09:00</option>
          </select>
        </div>

        {/* Tanggal Berobat */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">Tanggal Berobat / Jadwal Layanan</label>
          <input
            type="date"
            value={form.tanggalBerobat}
            onChange={(e) => onChange('tanggalBerobat', e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>

        {/* Keterangan */}
        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700">
            Keterangan / Keluhan Awal & Catatan Rujukan
          </label>
          <textarea
            rows={3}
            value={form.keterangan}
            onChange={(e) => onChange('keterangan', e.target.value)}
            placeholder="Catatan keluhan awal atau nomor rujukan Faskes 1..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-emerald-600 focus:bg-white"
          />
        </div>

        {/* Status SEP Bridging */}
        <div className="flex items-center justify-between rounded-2xl border border-sky-100 bg-sky-50/70 px-4 py-3 text-xs">
          <span className="font-semibold text-slate-700">Status SEP Bridging: Siap dicetak langsung</span>
          <span className="rounded-full bg-[#0D631B] px-3 py-1 text-[10px] font-extrabold text-white">Auto-Bridged</span>
        </div>
      </div>
    </div>
  )
}
